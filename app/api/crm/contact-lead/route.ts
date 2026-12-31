// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { emailLeadMessage } from "@/lib/email";
import { isMissingColumn } from "@/lib/db-errors";
import { buildStageChangeEvent, recordLeadEvent } from "@/lib/lead-events";
import { nextFollowUpAt } from "@/lib/follow-up";

// POST /api/crm/contact-lead — send email to lead, create chat, update stage
export async function POST(req: NextRequest) {
  try {
    const { leadId, to, subject, message, leadName } = await req.json();
    if (!leadId || !to || !subject || !message) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const sent = await emailLeadMessage({ to, name: leadName, subject, message });
    const emailSent = sent.success;
    const emailError = sent.success
      ? null
      : String((sent.error as { message?: string } | null)?.message ?? "the mail was rejected");

    // Update lead stage + append activity
    const admin = createAdminClient();

    // Who is doing this. Recorded on the event so "who replied to this lead,
    // and when" has an answer — the notes column never carried an actor.
    const staff = await createClient()
      .auth.getUser()
      .then((r) => r.data.user)
      .catch(() => null);
    const staffRow = staff
      ? (await admin.from("users").select("full_name, email").eq("id", staff.id).maybeSingle()).data
      : null;

    // Get current notes and stage
    const { data: currentLead } = await admin
      .from("crm_leads")
      .select("notes, stage")
      .eq("id", leadId)
      .single();
    // Only claim the email went out if it actually did. Previously this note
    // and the stage change were written unconditionally, so a rejected send
    // still moved the lead to `contacted` and dropped it out of the follow-up
    // queue while the customer received nothing.
    const activityNote = emailSent
      ? `\n[${new Date().toISOString()}] Email sent to ${to} - "${subject}"`
      : `\n[${new Date().toISOString()}] Email FAILED to ${to} - "${subject}" (${emailError ?? "unknown error"}) — lead left in its current stage`;

    const newNotes = (currentLead?.notes || "") + activityNote;

    const stageAfter =
      !currentLead?.stage || currentLead.stage === "lead" ? "contacted" : currentLead.stage;
    const leadPatch: Record<string, unknown> = {
      notes: newNotes,
      updated_at: new Date().toISOString(),
    };
    if (emailSent) {
      // Only a new lead moves. Writing to someone who already has a quote used to
      // drop them back to "contacted".
      leadPatch.stage = stageAfter;
      // Restart the follow-up clock from this contact. Leaving the old date in
      // place would have the engine chase hours after we just emailed them.
      leadPatch.follow_up_at = nextFollowUpAt(stageAfter)?.toISOString() ?? null;
    }

    // NOTE: this update used to write a `last_contact_at` column that no
    // migration ever created. PostgREST rejects the whole statement for an
    // unknown column, so the stage change and the note were silently lost —
    // leads never left the "lead" stage. Keep the column list to real ones and
    // check the error.
    const { error: leadUpdateError } = await admin
      .from("crm_leads")
      .update(leadPatch)
      .eq("id", leadId);
    if (leadUpdateError) {
      console.error(
        isMissingColumn(leadUpdateError)
          ? "[contact-lead] lead update failed — unapplied migration? " + leadUpdateError.message
          : "[contact-lead] lead update failed: " + leadUpdateError.message
      );
    } else {
      // Record the outcome on the timeline — including the failure, which is the
      // entry that matters when a customer says nobody ever replied.
      await recordLeadEvent(admin, {
        leadId,
        type: emailSent ? "email_sent" : "email_failed",
        actorId: staff?.id ?? null,
        actorLabel: staffRow?.full_name || staffRow?.email || "Staff",
        summary: emailSent
          ? `Email sent to ${to} — "${subject}"`
          : `Email FAILED to ${to} — "${subject}" (${emailError ?? "unknown error"})`,
        metadata: { to, subject, emailSent, emailError },
      });

      if (emailSent && currentLead?.stage !== stageAfter) {
        await recordLeadEvent(
          admin,
          buildStageChangeEvent({
            leadId,
            fromStage: currentLead?.stage ?? null,
            toStage: stageAfter,
            actorId: staff?.id ?? null,
            actorLabel: staffRow?.full_name || staffRow?.email || "Staff",
            metadata: { reason: "email sent" },
          })
        );
      }
    }

    // A lead with an account gets the same message in their portal chat, from the
    // person who wrote it.
    if (emailSent && staff?.id) {
      const { data: leadUser } = await admin
        .from("users")
        .select("id")
        .eq("email", to)
        .maybeSingle();
      if (leadUser?.id) {
        const { error: chatError } = await admin
          .from("messages")
          .insert({ from_user: staff.id, to_user: leadUser.id, body: message });
        if (chatError) console.error("[contact-lead] chat copy failed:", chatError.message);
        else
          await admin.from("notifications").insert({
            user_id: leadUser.id,
            type: "message",
            title: "New message from our team",
            body: subject,
            action_url: "/client/messages",
          });
      }
    }

    return NextResponse.json({
      success: true,
      emailSent,
      emailError,
      leadStage: emailSent ? stageAfter : "unchanged",
    });
  } catch (error: any) {
    console.error("[contact-lead]", error);
    return NextResponse.json({ error: error.message || "Failed" }, { status: 500 });
  }
}
