// @ts-nocheck
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/server";
import { BreadcrumbSchema } from "@/components/shared/StructuredData";
import { PricingContent } from "./PricingContent";

// Was built once and frozen: a price change, or a database error during the
// build, stayed on the page until the next deploy.
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/pricing" },
  title: "Pricing — Embroidery Digitizing from $7 — genxdigitizing",
  description:
    "Simple, transparent pricing. Embroidery digitizing from $7, vector redraw from $8, patch design from $5. Free revisions, free format conversions, free rush delivery.",
};

export default async function PricingPage() {
  const supabase = createAdminClient();
  const { data: tiers, error } = await supabase
    .from("service_tiers")
    .select("*")
    .eq("is_active", true)
    .order("sort_order");
  if (error) console.error("[pricing] tiers unavailable:", error.message);

  return (
    <>
      <BreadcrumbSchema
        items={[
          { name: "Home", url: "/" },
          { name: "Pricing", url: "/pricing" },
        ]}
      />
      <PricingContent tiers={tiers || []} />
    </>
  );
}
