// @ts-nocheck
export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getAdminUser } from "@/lib/supabase/get-user";
import { generateInvoicePDF } from "@/lib/pdf/invoice";
import { loadInvoice, toInvoiceData } from "@/lib/pdf/invoice-data";

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const user = await getAdminUser().catch(() => null);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = createAdminClient();
    const invoiceId = params.id;

    const inv = await loadInvoice(supabase, invoiceId);
    if (!inv) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    // Role check: admin, crm, or the client who owns this invoice
    const clientUserId = (inv.clients as any)?.users?.id;
    if (!["admin", "crm"].includes(user.role) && user.id !== clientUserId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Access guard: clients can only see their own invoices, admins/crm see all
    if (user.role === "client") {
      if (inv.clients?.id !== user.client_id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    const pdfBuffer = await generateInvoicePDF(await toInvoiceData(supabase, inv));

    // Optionally upload to storage and save URL (only if bucket available)
    try {
      const uploadPath = `invoices/${invoiceId}.pdf`;
      const { error: upErr } = await supabase.storage
        .from("invoices")
        .upload(uploadPath, pdfBuffer, {
          contentType: "application/pdf",
          upsert: true,
        });

      if (!upErr) {
        const {
          data: { publicUrl },
        } = supabase.storage.from("invoices").getPublicUrl(uploadPath);

        await supabase.from("invoices").update({ pdf_url: publicUrl }).eq("id", invoiceId);
      }
    } catch {
      // Non-fatal — PDF still served directly
    }

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="invoice-${inv.invoice_number}.pdf"`,
        "Content-Length": pdfBuffer.length.toString(),
        "Cache-Control": "private, max-age=0",
      },
    });
  } catch (err: any) {
    console.error("[invoice-pdf] Error:", err);
    return NextResponse.json({ error: err.message ?? "PDF generation failed" }, { status: 500 });
  }
}
