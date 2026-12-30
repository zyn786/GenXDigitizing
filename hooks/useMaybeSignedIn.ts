"use client";

import { useEffect, useState } from "react";

/**
 * True when a Supabase session cookie is present. A cheap hint, not proof: use
 * it to decide whether loading account code is worth it, never for access.
 * Starts false so the server and first client render match.
 */
export function useMaybeSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    setSignedIn(/(?:^|;\s*)sb-[^=]*auth-token/.test(document.cookie));
  }, []);
  return signedIn;
}
