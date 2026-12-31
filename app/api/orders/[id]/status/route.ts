// @ts-nocheck
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { alertCustomer } from "@/lib/whatsapp/alerts";
import { createAdminClient } from "@/lib/supabase/server";
import { notifyUsers } from "@/lib/notify-server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { initialInvoiceFields, needsPayment } from "@/lib/invoice-rules";
import {
  emailOrderDelivered,
  emailDesignerTaskAssigned,
  emailRevisionRequested,
  emailReviewRequest,
  emailPaymentRequired,
} from "@/lib/email";

/**
 * Terminal states map to an empty list, so nothing can leave them.
 *
 * `refunded` previously appeared in no transition list at all, yet both admin
 * status dropdowns offered it — selecting it always returned 422. It is now
 * reachable from the paid states. `cancelled` was only reachable from
 * `submitted`, which was stricter than the database: RLS already lets a client
 * cancel their own in-production order by direct write.
 */
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  submitted: ["assigned", "cancelled"],
  assigned: ["in_progress", "submitted", "cancelled"],
  in_progress: ["review", "assigned", "cancelled"],
  review: ["approved", "revision", "in_progress", "cancelled"],
  approved: ["delivered", "revision", "refunded"],
  delivered: ["revision", "delivered", "refunded"],
  revision: ["in_progress", "submitted"],
  cancelled: [],
  refunded: [],
};

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const user = await getAdminUser().catch(() => null);
    if (!user || !["admin", "crm"].includes(user.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();
    const orderId = params.id;
    const body = await req.json();
    const { status: newStatus, designer_id, admin_notes } = body;

    // Fetch current order
    const { data: order, error: fetchErr } = await supabase
      .from("orders")
      .select(
        `
        id, order_number, status, turnaround, output_format, price, sla_deadline,
        service_tier_id,
        service_tiers ( label ),
        clients (
          id, company_name,
          users ( id, full_name, email )
        ),
        designers (
          id,
          users ( id, full_name, email )
        )
      `
      )
      .eq("id", orderId)
      .single();

    if (fetchErr || !order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // Validate transition
    const allowed = ALLOWED_TRANSITIONS[order.status] ?? [];
    if (newStatus && !allowed.includes(newStatus)) {
      return NextResponse.json(
        {
          error: `Cannot transition from ${order.status} to ${newStatus}`,
        },
        { status: 422 }
      );
    }

    // Guard: an order cannot be delivered without a file to deliver. This state
    // was reachable — AdminOrderDetail.tsx even renders "No output files
    // uploaded" for it — meaning a customer could be marked delivered with
    // nothing attached, and nothing recorded that anything was wrong.
    if (newStatus === "delivered") {
      const { count: outputCount } = await supabase
        .from("order_files")
        .select("*", { count: "exact", head: true })
        .eq("order_id", orderId)
        .eq("file_type", "output");

      if (!outputCount) {
        return NextResponse.json(
          {
            error: "Cannot mark as delivered — no output file has been uploaded for this order.",
          },
          { status: 422 }
        );
      }
    }

    // Build update payload
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (newStatus) {
      updates.status = newStatus;
    }
    if (designer_id) {
      updates.designer_id = designer_id;
      updates.assigned_at = new Date().toISOString();
    }
    if (admin_notes) {
      updates.admin_notes = admin_notes;
    }

    // Timestamp fields
    if (newStatus === "assigned") {
      updates.assigned_at = new Date().toISOString();
    }
    if (newStatus === "in_progress") {
      updates.in_progress_at = new Date().toISOString();
    }
    // completed_at was never written by this route, so the "QA Review" timeline
    // entry in AdminOrderDetail.tsx could never render. delivered is the final
    // state in this lifecycle, so it doubles as completion.
    if (newStatus === "delivered") {
      updates.delivered_at = new Date().toISOString();
      updates.completed_at = new Date().toISOString();
    }

    // Apply update
    const { data: updated, error: updErr } = await supabase
      .from("orders")
      .update(updates)
      .eq("id", orderId)
      .select()
      .single();

    if (updErr || !updated) {
      return NextResponse.json({ error: "Update failed" }, { status: 500 });
    }

    // Audit log
    await supabase.from("audit_logs").insert({
      action: `order_status:${order.status}→${newStatus ?? order.status}`,
      entity: "orders",
      entity_id: orderId,
      user_id: user.id,
      new_data: updates,
    });

    // ── Invoice rows ───────────────────────────────────────────
    // An order paid with plan credits (or a 100% discount) has price 0. It
    // used to get a $0 *pending* invoice, and since output downloads require a
    // paid invoice (006_payment_gating_rls.sql), the customer could not get
    // their files until an admin marked "$0 due" as paid by hand. A $0 order
    // now gets its invoice already settled; the row still has to exist for the
    // download rule's join.
    const nothingToPay = !needsPayment(order.price);
    const newInvoiceRow = (clientId: string) => ({
      order_id: orderId,
      client_id: clientId,
      currency: "USD",
      ...initialInvoiceFields(order.price),
    });
    // Newest invoice for the order. maybeSingle() errored once an order had
    // two (order_id is no longer UNIQUE), read as "none", and added another.
    const findInvoice = async (cols: string) => {
      const { data } = await supabase
        .from("invoices")
        .select(cols)
        .eq("order_id", orderId)
        .order("created_at", { ascending: false })
        .limit(1);
      return data?.[0] ?? null;
    };

    // ── Auto-generate invoice when order reaches QA Review ──────
    if (newStatus === "review") {
      const existingInvoice = await findInvoice("id");

      if (!existingInvoice) {
        const clientId = (order.clients as any)?.id;

        if (clientId) {
          await supabase.from("invoices").insert(newInvoiceRow(clientId));

          // Notify admins: invoice ready for payment link
          const { data: admins } = nothingToPay
            ? { data: [] }
            : await supabase.from("users").select("id").eq("role", "admin").eq("is_active", true);

          if (admins?.length) {
            const { notifyRole } = await import("@/lib/notify-helpers");
            notifyRole("admin", {
              type: "payment",
              title: `Invoice ready — ${order.order_number}`,
              body: `Order reached quality check. The invoice is ready and the client can pay it from their Invoices page.`,
              action_url: `/admin/orders/${orderId}`,
            }).catch(console.error);
          }
        }
      }
    }

    const clientUser = (order.clients as any)?.users;
    const designerUser = (order.designers as any)?.users;
    const serviceName = (order.service_tiers as any)?.label ?? "Order";

    // ── Notifications + Emails per status ─────────────────────

    // When designer is assigned
    if (designer_id) {
      const { data: newDesigner } = await supabase
        .from("designers")
        .select("users ( id, full_name, email )")
        .eq("id", designer_id)
        .single();

      const designerUserNew = (newDesigner as any)?.users;
      if (designerUserNew) {
        const { notifyUser } = await import("@/lib/notify-helpers");
        notifyUser(designerUserNew.id, {
          type: "order_update",
          title: `New assignment — ${order.order_number}`,
          body: `${serviceName} · ${order.turnaround} turnaround`,
          action_url: `/designer/tasks`,
        }).catch(console.error);

        // Email designer
        emailDesignerTaskAssigned({
          to: designerUserNew.email,
          designerName: designerUserNew.full_name ?? "Designer",
          orderNumber: order.order_number,
          serviceName,
          turnaround: order.turnaround,
          deadline: order.sla_deadline ?? "Not set",
        }).catch(console.error);

        // Email client: designer assigned
        if (clientUser?.email) {
          const designerName = designerUserNew.full_name ?? "a digitizing artist";
          const { emailDesignerAssigned } = await import("@/lib/email");
          emailDesignerAssigned({
            to: clientUser.email,
            clientName: (clientUser.full_name as string) ?? "there",
            orderNumber: order.order_number,
            designerName,
          }).catch(console.error);
        }
      }
    }

    // When cancelled
    if (newStatus === "cancelled") {
      // Notify client
      if (clientUser) {
        await notifyUsers([clientUser.id], {
          type: "order_update",
          title: `Order cancelled — ${order.order_number}`,
          body: `Your ${serviceName} order has been cancelled. Contact support if you have questions.`,
          action_url: `/client/my-orders`,
        }).catch(console.error);
      }
      // Notify designer
      if (designerUser) {
        await notifyUsers([designerUser.id], {
          type: "order_update",
          title: `Order cancelled — ${order.order_number}`,
          body: `The ${serviceName} order assigned to you has been cancelled.`,
          action_url: `/designer/tasks`,
        }).catch(console.error);
      }
    }

    // When delivered — ensure invoice exists and notify client to pay
    if (newStatus === "delivered" && clientUser) {
      // Ensure invoice exists (defensive — may already exist from review stage)
      let invoiceForEmail: any = null;
      const existingInvoice = await findInvoice("id, status, payoneer_checkout_url");

      if (!existingInvoice) {
        const clientId = (order.clients as any)?.id;
        if (clientId) {
          const { data: newInv } = await supabase
            .from("invoices")
            .insert(newInvoiceRow(clientId))
            .select("id, status, payoneer_checkout_url")
            .single();

          invoiceForEmail = newInv;

          // Notify admins: payment link needed (not for a $0 order)
          const { data: admins } = nothingToPay
            ? { data: [] }
            : await supabase.from("users").select("id").eq("role", "admin").eq("is_active", true);

          if (admins?.length) {
            const { notifyRole } = await import("@/lib/notify-helpers");
            notifyRole("admin", {
              type: "payment",
              title: `Waiting for payment — ${order.order_number}`,
              body: `Order delivered. The client can pay from their Invoices page, then download.`,
              action_url: `/admin/orders/${orderId}`,
            }).catch(console.error);
          }
        }
      } else {
        invoiceForEmail = existingInvoice;
      }

      // Check if this is a revision re-delivery
      const { data: outputVersions } = await supabase
        .from("order_files")
        .select("version")
        .eq("order_id", orderId)
        .eq("file_type", "output");
      const maxVersion =
        outputVersions?.reduce((max: number, f: any) => Math.max(max, f.version ?? 1), 1) ?? 1;
      const isRevisionDelivery = maxVersion > 1;

      // Notify client
      await notifyUsers([clientUser.id], {
        type: "order_update",
        title: isRevisionDelivery
          ? `Revision files ready — ${order.order_number}`
          : `Order ready — ${order.order_number}`,
        body: isRevisionDelivery
          ? `Your requested changes are complete! Tap to download.`
          : invoiceForEmail?.status === "paid"
            ? `Your ${serviceName} is ready! Tap to download.`
            : `Your ${serviceName} is ready! Tap to review and pay.`,
        action_url: `/client/my-orders`,
      }).catch(console.error);

      // Send payment-required email if invoice is unpaid
      if (invoiceForEmail && invoiceForEmail.status !== "paid") {
        emailPaymentRequired({
          to: clientUser.email,
          clientName: clientUser.full_name ?? "there",
          orderNumber: order.order_number,
          serviceName,
          amount: Number(order.price),
          portalUrl: `${process.env.NEXT_PUBLIC_APP_URL}/client/my-orders`,
        }).catch(console.error);
      }

      // Also send delivery email with payment note
      emailOrderDelivered({
        to: clientUser.email,
        clientName: clientUser.full_name ?? "there",
        orderNumber: order.order_number,
        serviceName,
        downloadUrl: `${process.env.NEXT_PUBLIC_APP_URL}/client/my-orders`,
      }).catch(console.error);

      // Send review request
      // emailReviewRequest takes serviceName, not reviewUrl — passing the wrong
      // key left serviceName undefined, so the customer received
      // "your undefined for order …" and the order number was dropped.
      emailReviewRequest({
        to: clientUser.email,
        clientName: clientUser.full_name ?? "there",
        orderNumber: order.order_number,
        serviceName: (order as any).service_tiers?.label ?? "order",
      }).catch(console.error);
    }

    if (newStatus === "delivered") {
      const invoice = await findInvoice("status");
      await alertCustomer(supabase, {
        clientId: (order.clients as any)?.id,
        name: clientUser?.full_name,
        orderNumber: order.order_number,
        update: invoice?.status === "paid" ? "ready" : "ready_to_pay",
      });
    }

    // When admin approves designer work (internal, NOT visible to client)
    if (newStatus === "approved") {
      if (designerUser) {
        // Query builders are thenable but have no .catch() — awaiting the
        // insert and logging its error is the only safe form.
        const { error: notifyError } = await supabase.from("notifications").insert({
          user_id: designerUser.id,
          type: "order_update",
          title: `Design approved — ${order.order_number}`,
          body: "Your work has been approved by admin. Pending client release.",
          action_url: `/designer/tasks`,
        });
        if (notifyError)
          console.error("[status] Approve notification failed:", notifyError.message);
      }
      // Notify admins that order is ready for client release
      const { data: admins } = await supabase
        .from("users")
        .select("id")
        .eq("role", "admin")
        .eq("is_active", true);
      if (admins?.length) {
        await supabase.from("notifications").insert(
          admins.map((a: any) => ({
            user_id: a.id,
            type: "order_update",
            title: `Ready for release — ${order.order_number}`,
            body: `Design approved. Release to client from the order detail page.`,
            action_url: `/admin/orders/${orderId}`,
          }))
        );
      }
    }

    // When revision requested
    if (newStatus === "revision") {
      // Notify designer
      if (designerUser) {
        const revisionBody = admin_notes
          ? `Revision notes: ${admin_notes}`
          : "Changes requested. Check task details.";

        const { error: notifyError } = await supabase.from("notifications").insert({
          user_id: designerUser.id,
          type: "order_update",
          title: `Revision requested — ${order.order_number}`,
          body: revisionBody,
          action_url: `/designer/tasks`,
        });
        if (notifyError)
          console.error("[status] Revision notification failed:", notifyError.message);

        emailRevisionRequested({
          to: designerUser.email,
          clientName: (order.clients as any)?.company_name ?? "Client",
          orderNumber: order.order_number,
          revisionNotes: admin_notes ?? "See task details for revision instructions.",
        }).catch(console.error);
      }
    }

    return NextResponse.json({ success: true, order: updated });
  } catch (err: any) {
    console.error("[order-status] Error:", err);
    return NextResponse.json({ error: err.message ?? "Internal error" }, { status: 500 });
  }
}
