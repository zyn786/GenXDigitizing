"use client";

import dynamic from "next/dynamic";
import { useMaybeSignedIn } from "@/hooks/useMaybeSignedIn";

const LiveOrderProvider = dynamic(
  () => import("./LiveOrderProvider").then((m) => m.LiveOrderProvider),
  { ssr: false }
);

/**
 * LiveOrderProvider already did nothing for signed-out visitors, but it sat in
 * the root layout, so every public page downloaded the Supabase client and
 * polled every 30 seconds to find that out.
 */
export function LiveOrderGate() {
  return useMaybeSignedIn() ? <LiveOrderProvider /> : null;
}
