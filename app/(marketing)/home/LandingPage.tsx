import Link from "next/link";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { StitchIcon } from "@/components/ui/StitchIcon";
import { LinkButton } from "@/components/ui/LinkButton";
import { SITE_CLAIMS, SITE_INFO } from "@/lib/site-config";
import { TrustStatsSection, type LiveStats } from "@/components/shared/TrustStatsSection";
import { MobileCtaBar } from "@/components/marketing/MobileCtaBar";
import { PlanPlanner } from "@/components/upsell/PlanPlanner";
import { PortfolioPreviewLazy } from "./PortfolioPreviewLazy";
import { BeforeAfter } from "./BeforeAfter";
import { HeroVideo } from "./HeroVideo";
import { QuickEstimate, type Tier } from "./QuickEstimate";

/**
 * Home page. A server component: only the estimator, the before/after slider,
 * the plan planner and the portfolio ship JavaScript. The previous version was
 * one 1,685-line client component that hydrated every word on the page and
 * rendered two heroes, hiding one with CSS.
 */

const POSTER = "https://res.cloudinary.com/djoixgojj/video/upload";
const STANDARD_PRICE = Number(SITE_CLAIMS.price.value.replace(/[^0-9.]/g, ""));
const WHATSAPP = `https://wa.me/${SITE_INFO.whatsapp}?text=${encodeURIComponent("Hi, I'd like a quote for a design.")}`;
const WRAP = "mx-auto max-w-[1200px] px-5 sm:px-8";
const SECTION = "py-16 sm:py-24";

const SERVICES = [
  { icon: "digitizing", title: "Embroidery digitizing", text: "Stitch files for any garment, placed by hand.", href: "/services/embroidery-digitizing" },
  { icon: "cap", title: "Caps and 3D puff", text: "Built for curved fronts and raised foam.", href: "/services/3d-puff-digitizing" },
  { icon: "jacket", title: "Jacket backs", text: "Large designs that stay flat and sew clean.", href: "/services/jacket-back-digitizing" },
  { icon: "chest", title: "Left chest logos", text: "Small lettering that stays readable.", href: "/services/left-chest-digitizing" },
  { icon: "vector", title: "Vector art", text: "Rough images redrawn as AI, EPS or SVG.", href: "/services/vector-art-conversion" },
  { icon: "patch", title: "Custom patches", text: "Embroidered, woven, PVC and leather designs.", href: "/services/custom-patches" },
] as const;

const MACHINES = [
  ["Tajima, Barudan", "DST"],
  ["Brother, Babylock", "PES"],
  ["Wilcom", "EMB"],
  ["Janome", "JEF"],
  ["Melco", "EXP"],
  ["Singer", "XXX"],
  ["Husqvarna, Viking", "HUS, VIP"],
];

const PROMISES = [
  { title: "Digitized by hand", text: "No auto-trace. Stitch angle, density and underlay are set for your fabric." },
  { title: "Rush costs nothing extra", text: "Standard is 24 hours. Rush is 6 and urgent is 3, at the same price." },
  { title: "Free revisions, no limit", text: "If it does not run right on your machine, we keep working on it." },
  { title: "Every machine format", text: "DST, PES, EMB, JEF, XXX, VIP, HUS and EXP. Ask for more than one." },
];

const STEPS = [
  { title: "Upload", text: "Send your artwork, the size and where it goes. A phone photo is fine." },
  { title: "We digitize", text: "A digitizer plots the stitches for your fabric and machine." },
  { title: "You approve", text: "Check the preview and ask for changes. Revisions are free." },
  { title: "Download and sew", text: "Pay, then download every format you asked for." },
];

const PRICE_GROUPS = [
  { category: "digitizing", name: "Embroidery digitizing", fallback: "$7" },
  { category: "vector", name: "Vector art", fallback: "$8" },
  { category: "sewout", name: "Patch design", fallback: "$5" },
];

function Heading({ id, title, text }: { id: string; title: string; text?: string }) {
  return (
    <div className="mb-9 max-w-[640px] sm:mb-12">
      <h2
        id={id}
        className="text-balance font-syne text-[clamp(28px,4.4vw,44px)] font-bold leading-[1.1] text-[var(--txt)]"
      >
        {title}
      </h2>
      {text && <p className="mt-3 text-base leading-relaxed text-[var(--txt2)] sm:text-[17px]">{text}</p>}
    </div>
  );
}

function Hero({ tiers }: { tiers: Tier[] }) {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative -mt-[100px] overflow-hidden bg-[var(--ink)] pt-[100px] text-white"
    >
      <div className="absolute inset-0">
        <picture>
          <source media="(max-width: 1023px)" srcSet={`${POSTER}/q_auto:low,f_auto,w_600/v1781040748/hero-bg-desktop_ogydtd.jpg`} />
          {/* Plain <img>: already sized by the CDN, and it must be in the first HTML. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`${POSTER}/q_auto:low,so_0,w_1200/v1781040748/hero-bg-desktop_ogydtd.jpg`}
            alt=""
            width={1200}
            height={675}
            fetchPriority="high"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </picture>
        <HeroVideo />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,20,40,0.82),rgba(8,20,40,0.72))] lg:bg-[linear-gradient(90deg,rgba(8,20,40,0.92)_0%,rgba(8,20,40,0.78)_50%,rgba(8,20,40,0.5)_100%)]" />
      </div>

      <div
        className={`${WRAP} relative grid items-center gap-10 py-12 sm:py-16 lg:min-h-[640px] lg:grid-cols-[1.25fr_minmax(0,400px)] lg:gap-16 lg:py-20`}
      >
        <div>
          <h1
            id="hero-heading"
            className="text-balance font-syne text-[clamp(40px,8.2vw,76px)] font-extrabold leading-[0.98]"
          >
            Real digitizers. Files that run clean.
          </h1>
          <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-white/85 sm:text-lg">
            Hand-digitized embroidery files, vector art and patch designs from {SITE_CLAIMS.price.value},
            delivered in {SITE_CLAIMS.turnaround.value.replace("h", " hours")}.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <LinkButton href="/upload" size="lg">
              Get a free quote <ArrowRight size={17} aria-hidden="true" />
            </LinkButton>
            <LinkButton href={WHATSAPP} variant="glass" size="lg">
              Ask on WhatsApp
            </LinkButton>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/80">
            {["No account needed", "First sample free for new clients", "Pay after you approve"].map((t) => (
              <li key={t} className="inline-flex items-center gap-1.5">
                <Check size={16} className="text-[#86EFAC]" aria-hidden="true" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <QuickEstimate tiers={tiers} standardPrice={STANDARD_PRICE} />
      </div>
    </section>
  );
}

export function LandingPage({
  tiers,
  liveStats,
  faqs,
}: {
  tiers: Tier[];
  liveStats: LiveStats;
  faqs: { q: string; a: string }[];
}) {
  return (
    <div className="bg-[var(--bg)] pb-20 text-[var(--txt)] sm:pb-0">
      <Hero tiers={tiers} />
      <MobileCtaBar />
      <TrustStatsSection stats={liveStats} />

      <section aria-label="Machine formats" className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className={`${WRAP} py-6 md:flex md:items-center md:gap-8`}>
          <h2 className="mb-3 flex-shrink-0 font-inter text-sm font-semibold !tracking-normal text-[var(--txt)] md:mb-0">
            Ready for your machine
          </h2>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {MACHINES.map(([brand, format]) => (
              <li key={format} className="text-[13px] text-[var(--txt2)]">
                {brand} <strong className="text-[var(--txt)]">{format}</strong>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={SECTION} aria-labelledby="services-heading">
        <div className={WRAP}>
          <Heading
            id="services-heading"
            title="What do you need made?"
            text="One team for the stitch file, the clean artwork and the patch."
          />
          <ul className="grid gap-px overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--border)] sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map((s) => (
              <li key={s.title} className="bg-[var(--surface)]">
                <Link
                  href={s.href}
                  className="group flex h-full items-center gap-4 p-5 text-[var(--txt)] no-underline transition-colors hover:bg-[var(--blue-light)] sm:p-7"
                >
                  <StitchIcon name={s.icon} className="flex-shrink-0" />
                  <span className="flex-1">
                    <span className="block font-syne text-lg font-bold">{s.title}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-[var(--txt2)]">{s.text}</span>
                  </span>
                  <ArrowRight
                    size={17}
                    aria-hidden="true"
                    className="flex-shrink-0 text-[var(--txt3)] group-hover:text-[var(--blue)]"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <PortfolioPreviewLazy />

      <section className={`${SECTION} below-fold bg-[var(--surface)]`} aria-labelledby="compare-heading">
        <div className={`${WRAP} grid items-center gap-10 lg:grid-cols-[1.2fr_1fr] lg:gap-16`}>
          <BeforeAfter />
          <div>
            <Heading id="compare-heading" title="From rough art to a file you can sew" />
            <ul className="-mt-4 divide-y divide-dashed divide-[var(--border3)]">
              {PROMISES.map((p) => (
                <li key={p.title} className="py-4">
                  <h3 className="font-syne text-[17px] font-bold">{p.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--txt2)]">{p.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className={`${SECTION} below-fold`} aria-labelledby="process-heading">
        <div className={WRAP}>
          <Heading id="process-heading" title="Four steps, usually one day" />
          <ol className="grid gap-8 lg:grid-cols-4 lg:gap-6">
            {STEPS.map((s, i) => (
              <li key={s.title} className="stitch-step relative pl-14 lg:pl-0 lg:pt-14">
                <span className="num absolute left-0 top-0 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--ink)] font-syne text-sm font-bold text-white">
                  {i + 1}
                </span>
                <h3 className="font-syne text-lg font-bold">{s.title}</h3>
                <p className="mt-1 max-w-[34ch] text-sm leading-relaxed text-[var(--txt2)]">{s.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12 flex items-start gap-4 rounded-2xl border border-dashed border-[var(--success)] bg-[var(--success-light)] p-5 sm:items-center sm:p-6">
            <ShieldCheck size={26} className="flex-shrink-0 text-[var(--success-text)]" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-[var(--txt2)] sm:text-[15px]">
              <strong className="text-[var(--txt)]">Sew-out guarantee.</strong> If a file does not sew
              correctly because of the digitizing, we fix it free. There is no time limit.
            </p>
          </div>
        </div>
      </section>

      <section className={`${SECTION} below-fold bg-[var(--surface)]`} aria-labelledby="pricing-heading">
        <div className={WRAP}>
          <Heading
            id="pricing-heading"
            title="Prices you can see before you ask"
            text="Revisions, rush delivery and extra formats are included in every price."
          />
          <div className="mb-10 grid gap-5 md:grid-cols-3">
            {PRICE_GROUPS.map((g) => {
              const rows = tiers.filter((t) => t.category === g.category);
              const from = rows.length ? `$${Math.min(...rows.map((r) => Number(r.price)))}` : g.fallback;
              return (
                <div key={g.category} className="flex flex-col rounded-2xl border border-[var(--border2)] p-6">
                  <h3 className="font-syne text-lg font-bold">{g.name}</h3>
                  <p className="mb-4 mt-1">
                    <span className="text-sm text-[var(--txt2)]">from </span>
                    <span className="num font-syne text-4xl font-bold">{from}</span>
                  </p>
                  <ul className="mb-6 flex-1 divide-y divide-[var(--border)] text-sm">
                    {rows.slice(0, 5).map((r) => (
                      <li key={r.id} className="flex justify-between gap-4 py-2.5">
                        <span className="text-[var(--txt2)]">
                          {r.label}
                          <span className="block text-[12px] text-[var(--txt3)]">{r.size_desc}</span>
                        </span>
                        <span className="num font-semibold">${Number(r.price)}</span>
                      </li>
                    ))}
                  </ul>
                  <LinkButton href="/upload" variant="outline" className="w-full">
                    Get a quote
                  </LinkButton>
                </div>
              );
            })}
          </div>
          <PlanPlanner unitPrice={STANDARD_PRICE} />
        </div>
      </section>

      <section className={`${SECTION} below-fold`} aria-labelledby="faq-heading">
        <div className={`${WRAP} grid gap-6 lg:grid-cols-[1fr_1.7fr] lg:gap-16`}>
          <div>
            <Heading id="faq-heading" title="Questions before you order" />
            <p className="-mt-5 text-sm text-[var(--txt2)] sm:-mt-8">
              Something else?{" "}
              <a href={WHATSAPP} target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--blue)]">
                Message us on WhatsApp
              </a>
            </p>
          </div>
          <div className="divide-y divide-[var(--border2)] border-y border-[var(--border2)]">
            {faqs.map((f) => (
              <details key={f.q} className="group">
                <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-4 py-3 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span
                    aria-hidden="true"
                    className="text-xl font-normal text-[var(--txt3)] transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="max-w-[62ch] pb-5 text-sm leading-relaxed text-[var(--txt2)]">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[var(--ink)] text-white">
        <div className={`${WRAP} flex flex-col gap-7 py-14 sm:py-20 lg:flex-row lg:items-center lg:justify-between`}>
          <div>
            <h2 className="max-w-[18ch] text-balance font-syne text-[clamp(28px,4.4vw,44px)] font-bold leading-[1.1]">
              Send one design and test us
            </h2>
            <p className="mt-3 max-w-[48ch] text-white/75">
              New clients get one free sample. Run it on your own machine before you spend anything.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <LinkButton href="/upload" variant="light" size="lg">
              Upload a design
            </LinkButton>
            <LinkButton href="/register" variant="glass" size="lg">
              Create an account
            </LinkButton>
          </div>
        </div>
      </section>
    </div>
  );
}
