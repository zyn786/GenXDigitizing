// @ts-nocheck
export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { getAdminUser } from "@/lib/supabase/get-user";
import { createAdminClient } from "@/lib/supabase/server";
import { Topbar } from "@/components/portals/Topbar";
import { RealtimeRefresher } from "@/components/RealtimeRefresher";
import { BOXES, loadMailbox } from "@/lib/email/mailbox";
import { winBackDraft } from "@/lib/win-back";
import { EmailClient } from "./EmailClient";

export default async function AdminEmailPage(props: {
  searchParams: Promise<{
    box?: string;
    q?: string;
    page?: string;
    client?: string;
    blank?: string;
  }>;
}) {
  const { box, q, page, client: clientId, blank } = await props.searchParams;
  const db = createAdminClient();
  // Together, because each trip to the database is slow. Nothing read here
  // leaves the server before the role check below.
  const [user, mailbox, { data: failures }, { data: client }] = await Promise.all([
    getAdminUser(),
    loadMailbox(db, {
      box: BOXES.includes(box) ? box : "inbox",
      q: typeof q === "string" ? q : "",
      page: parseInt(page, 10) || 1,
    }),
    db
      .from("email_failures")
      .select("id, to_email, subject, error, created_at")
      .eq("resolved", false)
      .order("created_at", { ascending: false })
      .limit(50),
    // ?client=<id> opens a new email to that customer. Only the id travels in
    // the address; the email is looked up here, after the role check.
    clientId
      ? db.from("clients").select("users(full_name, email)").eq("id", clientId).maybeSingle()
      : { data: null },
  ]);
  // Required: these reads use the service-role client, which skips the
  // database's own access rules, and getAdminUser() accepts every role.
  if (user.role !== "admin") redirect("/login");

  const person = client?.users;
  const draft = person?.email
    ? {
        to: person.email,
        ...(blank ? { subject: "", message: "" } : winBackDraft(person.full_name)),
      }
    : undefined;

  return (
    <>
      <Topbar title="Email" subtitle="Read, answer and send" user={user} />
      {/* Subscribes to the tables, because realtime does not fire for the
          email_thread_summary view. */}
      <RealtimeRefresher
        configs={[
          { table: "received_emails", events: ["INSERT", "UPDATE", "DELETE"] },
          { table: "sent_emails", events: ["INSERT", "UPDATE", "DELETE"] },
        ]}
        debounceMs={600}
      />
      <EmailClient mailbox={mailbox} failures={failures ?? []} draft={draft} />
    </>
  );
}
