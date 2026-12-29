// @ts-nocheck
import type { Metadata } from "next";
import { PortalLayout } from "@/components/portals/PortalLayout";

export const metadata: Metadata = {
  title: { default: "CRM", template: "%s | CRM — genxdigitizing" },
  robots: { index: false, follow: false },
};

export default function CRMLayout({ children }: { children: React.ReactNode }) {
  return <PortalLayout requiredRole="crm">{children}</PortalLayout>;
}
