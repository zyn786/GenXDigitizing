// @ts-nocheck
export const dynamic = "force-dynamic";

import Link from "next/link";
import { getAdminUser } from "@/lib/supabase/get-user";
import { Topbar } from "@/components/portals/Topbar";
import { createClient } from "@/lib/supabase/server";
import { CRMProfileForm } from "./CRMProfileForm";

const card =
  "mb-3.5 rounded-[14px] border border-[var(--border)] bg-[var(--surface)] px-[22px] py-5";
const heading = "mb-4 font-syne text-sm font-bold text-[var(--txt)]";

export default async function CRMSettingsPage() {
  const user = await getAdminUser();
  const supabase = createClient();

  const { data: profile } = await supabase
    .from("users")
    .select("id, full_name, email, role")
    .eq("id", user.id)
    .single();

  return (
    <>
      <Topbar title="Settings" subtitle="CRM account & preferences" user={user} />
      <div className="portal-content">
        <div className="max-w-[560px]">
          <section className={card}>
            <h3 className={heading}>My profile</h3>
            <CRMProfileForm
              userId={user.id}
              initialName={profile?.full_name ?? ""}
              email={profile?.email ?? user.email ?? ""}
              roleLabel={profile?.role === "admin" ? "Admin" : "CRM Agent"}
            />
          </section>

          {/* The old toggles here were static and saved nothing; there is no
              preference storage, so say what actually happens instead. */}
          <section className={card}>
            <h3 className={heading}>Notifications</h3>
            <p className="text-[13px] leading-relaxed text-[var(--txt2)]">
              Your notifications appear in the bell menu at the top of every page and on the{" "}
              <Link
                href="/crm/notifications"
                className="font-medium text-[#2563EB] hover:underline"
              >
                Notifications
              </Link>{" "}
              page.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}
