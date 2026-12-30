import Link from "next/link";
import { Check } from "lucide-react";
import { LinkButton } from "@/components/ui/LinkButton";
import { PlanPlanner } from "@/components/upsell/PlanPlanner";
import { SITE_CLAIMS, SITE_INFO } from "@/lib/site-config";

const STANDARD_DESIGN_PRICE = Number(SITE_CLAIMS.price.value.replace(/[^0-9.]/g, ""));
const WRAP = "mx-auto max-w-[1200px] px-5 sm:px-8";

interface ServiceTier {
  id: string;
  category: string;
  label: string;
  size_desc: string;
  price: number;
  est_hours: string;
  is_big_design: boolean;
}

const CATEGORIES = [
  {
    id: "digitizing",
    name: "Embroidery digitizing",
    text: "Machine-ready stitch files for caps, chests, jackets and more.",
    from: 7,
  },
  { id: "vector", name: "Vector art", text: "Your image redrawn as clean, scalable artwork.", from: 8 },
  { id: "sewout", name: "Patch design", text: "Patch artwork planned for production.", from: 5 },
];

const INCLUDED = [
  "Unlimited revisions",
  "Rush (6 h) and urgent (3 h) delivery",
  "Every machine format",
  "A check on every file before delivery",
  "Pay only when satisfied with the preview",
];

/** Server component. Only the plan planner ships JavaScript. */
export function PricingContent({ tiers }: { tiers: ServiceTier[] }) {
  return (
    <div className="bg-[var(--bg)] text-[var(--txt)]">
      <header className={`${WRAP} pb-10 pt-12 sm:pb-14 sm:pt-20`}>
        <h1 className="max-w-[14ch] text-balance font-syne text-[clamp(38px,7vw,68px)] font-bold leading-[1.04]">
          One price per design. Extras included.
        </h1>
        <p className="mt-5 max-w-[56ch] text-base leading-relaxed text-[var(--txt2)] sm:text-lg">
          The price depends on the service and size. Speed, revisions and file formats never add to it.
        </p>
        <ul className="mt-7 flex flex-col gap-2.5 text-sm text-[var(--txt2)] sm:flex-row sm:flex-wrap sm:gap-x-6">
          {INCLUDED.map((t) => (
            <li key={t} className="flex items-center gap-2">
              <Check size={16} className="flex-shrink-0 text-[var(--success)]" aria-hidden="true" /> {t}
            </li>
          ))}
        </ul>
      </header>

      <div className="border-y border-[var(--border)] bg-[var(--surface)]">
        <div className={`${WRAP} divide-y divide-dashed divide-[var(--border3)]`}>
          {CATEGORIES.map((c) => {
            const rows = tiers.filter((t) => t.category === c.id);
            const from = rows.length ? Math.min(...rows.map((r) => Number(r.price))) : c.from;
            return (
              <section
                key={c.id}
                aria-labelledby={`price-${c.id}`}
                className="grid gap-6 py-10 sm:py-14 lg:grid-cols-[1fr_1.7fr] lg:gap-16"
              >
                <div>
                  <h2 id={`price-${c.id}`} className="font-syne text-2xl font-bold sm:text-3xl">
                    {c.name}
                  </h2>
                  <p className="mt-2 max-w-[38ch] text-[15px] leading-relaxed text-[var(--txt2)]">{c.text}</p>
                  <p className="mt-5">
                    <span className="text-sm text-[var(--txt2)]">from </span>
                    <span className="num font-syne text-5xl font-bold">${from}</span>
                  </p>
                  <LinkButton href="/upload" className="mt-6 hidden lg:inline-flex">
                    Get a quote
                  </LinkButton>
                </div>
                <div>
                  {rows.length > 0 ? (
                    <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                      {rows.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-4 py-4">
                          <div>
                            <p className="font-semibold">{t.label}</p>
                            <p className="mt-0.5 text-[13px] text-[var(--txt2)]">
                              {[t.size_desc, t.est_hours].filter(Boolean).join(" · ")}
                            </p>
                          </div>
                          <p className="num font-syne text-2xl font-bold">${Number(t.price)}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-[15px] text-[var(--txt2)]">
                      Send your design and we will confirm the exact price, free.
                    </p>
                  )}
                  <LinkButton href="/upload" className="mt-6 w-full lg:hidden">
                    Get a quote
                  </LinkButton>
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <div className={`${WRAP} py-14 sm:py-20`}>
        <PlanPlanner unitPrice={STANDARD_DESIGN_PRICE} />
        <p className="mt-10 text-center text-[15px] text-[var(--txt2)]">
          Not sure which size you need?{" "}
          <Link href="/contact" className="font-semibold text-[var(--blue)]">
            Ask us
          </Link>{" "}
          or{" "}
          <a
            href={`https://wa.me/${SITE_INFO.whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-[var(--blue)]"
          >
            message us on WhatsApp
          </a>
          .
        </p>
      </div>
    </div>
  );
}
