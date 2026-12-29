// @ts-nocheck
import type { Metadata } from "next";
import { PortalLayout } from "@/components/portals/PortalLayout";

export const metadata: Metadata = {
  title: { default: "Designer Portal", template: "%s | Designer — genxdigitizing" },
  robots: { index: false, follow: false },
};

export default function DesignerLayout({ children }: { children: React.ReactNode }) {
  return <PortalLayout requiredRole="designer">{children}</PortalLayout>;
}
