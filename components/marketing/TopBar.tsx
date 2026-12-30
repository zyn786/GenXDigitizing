import { Glyph } from "@/components/ui/Glyph";
import { Mail, Phone } from "lucide-react";
import { SITE_INFO } from "@/lib/site-config";

export function TopBar() {
  const showPhone = SITE_INFO.phone !== null;

  return (
    <div className="fixed inset-x-0 top-0 z-[110] h-9 bg-[#2563EB] shadow-[0_1px_8px_rgba(37,99,235,0.2)]">
      <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between px-4 sm:px-6 md:px-10 lg:px-12">
        <a
          href={`mailto:${SITE_INFO.email}`}
          className="flex h-9 flex-shrink-0 items-center gap-1.5 text-[12px] font-medium text-white/90 no-underline transition-colors hover:text-white"
        >
          <Mail size={13} aria-hidden="true" />
          <span>{SITE_INFO.email}</span>
        </a>

        <span className="hidden whitespace-nowrap px-3 text-[12px] font-semibold tracking-wide text-white sm:block">
          <Glyph e="🎉" /> Free first file — No credit card needed
        </span>

        {showPhone ? (
          <a
            href={`tel:${SITE_INFO.phone}`}
            className="flex h-9 flex-shrink-0 items-center gap-1.5 text-[12px] font-medium text-white/90 no-underline transition-colors hover:text-white"
          >
            <Phone size={13} aria-hidden="true" />
            <span>{SITE_INFO.phone}</span>
          </a>
        ) : (
          <span className="flex-shrink-0" />
        )}
      </div>
    </div>
  );
}
