"use client";

import { Glyph } from "@/components/ui/Glyph";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Check, ChevronDown, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { SITE_CLAIMS, SITE_INFO } from "@/lib/site-config";

/* ── Constants ─────────────────────────────────── */
const ROTATING_WORDS = ["Just Quality.", "No Auto-Trace.", "Pure Craft."];
const SERVICE_CARDS = [
  { emoji: "🧵", title: "Embroidery Digitizing", label: "DST, PES, EMB + more" },
  { emoji: "✏️", title: "Vector Artwork", label: "AI / EPS / SVG" },
  { emoji: "🏷️", title: "Custom Patches", label: "Merrow / PVC / Woven" },
  { emoji: "🧢", title: "3D Puff Caps", label: "Raised foam stitching" },
  { emoji: "🧥", title: "Jacket Back", label: "Large-format backs" },
  { emoji: "👕", title: "Left Chest", label: "Small logos, crisp text" },
  { emoji: "🎽", title: "Sleeve Logo", label: "Left / Right Arm" },
  { emoji: "🎀", title: "Appliqué", label: "Tackle Twill" },
  { emoji: "🏅", title: "Chenille", label: "Varsity Lettering" },
  { emoji: "🛡️", title: "Emblems", label: "Merrowed Edge" },
  { emoji: "🧣", title: "Beanies", label: "Stretch-Friendly" },
  { emoji: "👜", title: "Tote Bags", label: "Canvas / Denim" },
];
const ASSURANCES = ["Free quote", "No payment up front", "Pay after preview"];

const POSTER =
  "https://res.cloudinary.com/djoixgojj/video/upload/q_auto:low,f_auto,w_600/v1781040748/hero-bg-desktop_ogydtd.jpg";

/** Linear map of p in [a,b] to [from,to], clamped. */
function ramp(p: number, a: number, b: number, from: number, to: number) {
  const t = Math.min(1, Math.max(0, (p - a) / (b - a)));
  return from + (to - from) * t;
}

function ServiceMarquee({ reverse = false }: { reverse?: boolean }) {
  return (
    <div className="-mx-4 w-screen overflow-hidden [-webkit-mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)] [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
      <div
        className={`flex w-max gap-2 pl-4 ${reverse ? "animate-marquee-rev" : "animate-marquee"}`}
      >
        {[...SERVICE_CARDS, ...SERVICE_CARDS].map((card, i) => (
          <div
            key={`${reverse ? "r" : "f"}-${card.title}-${i}`}
            aria-hidden={i >= SERVICE_CARDS.length || undefined}
            className="flex flex-shrink-0 items-center gap-2 rounded-xl border border-white/10 bg-white/15 px-2.5 py-1.5"
          >
            <span className="flex-shrink-0 text-base text-white/90">
              <Glyph e={card.emoji} />
            </span>
            <div className="min-w-0">
              <div className="whitespace-nowrap text-[10px] font-semibold text-white">
                {card.title}
              </div>
              <div className="whitespace-nowrap text-[8px] text-white/50">{card.label}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Phone hero. Server-rendered (it used to render nothing until mount, so
 * phones painted a blank first screen), with the background fading out as you
 * scroll. The fade is three opacities written straight to the DOM from one
 * passive scroll listener per animation frame: no re-renders, no library.
 */
export function MobileHeroScroll() {
  const bgRef = useRef<HTMLDivElement>(null);
  const edgeRef = useRef<HTMLDivElement>(null);
  const cueRef = useRef<HTMLDivElement>(null);
  const [showVideo, setShowVideo] = useState(false);
  const [wordIndex, setWordIndex] = useState(0);

  // Rotating word
  useEffect(() => {
    const id = setInterval(() => setWordIndex((i) => (i + 1) % ROTATING_WORDS.length), 3000);
    return () => clearInterval(id);
  }, []);

  // Video only on capable devices; poster image is the first paint either way.
  useEffect(() => {
    const mem = (navigator as any).deviceMemory;
    const cores = navigator.hardwareConcurrency || 4;
    const saveData = (navigator as any).connection?.saveData;
    const lowEnd = (mem && mem <= 3) || cores <= 3 || saveData;
    if (!lowEnd) setShowVideo(true);
  }, []);

  // Scroll-linked fade
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const apply = () => {
      frame = 0;
      const p = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight || 800)));
      if (bgRef.current) bgRef.current.style.opacity = String(ramp(p, 0, 0.7, 1, 0.04));
      if (edgeRef.current) edgeRef.current.style.opacity = String(ramp(p, 0.05, 0.35, 0, 1));
      if (cueRef.current) cueRef.current.style.opacity = String(ramp(p, 0, 0.05, 1, 0));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="relative overflow-x-hidden">
      <div className="relative z-10 flex h-[100dvh] flex-col items-center justify-center overflow-hidden">
        {/* Background: poster first, video once we know the device can take it */}
        <div ref={bgRef} className="absolute inset-0">
          <Image
            src={POSTER}
            alt=""
            fill
            className="object-cover"
            priority
            unoptimized
            sizes="100vw"
          />
          {showVideo && (
            <video
              className="absolute inset-0 h-full w-full object-cover"
              muted
              loop
              playsInline
              autoPlay
              poster={POSTER}
              width={1080}
              height={1920}
            >
              <source
                src="https://res.cloudinary.com/djoixgojj/video/upload/q_auto:good,w_750/v1781040746/hero-bg-mobile_yz4bkh.webm"
                type="video/webm"
              />
              <source
                src="https://res.cloudinary.com/djoixgojj/video/upload/vc_h264,q_auto:good,w_750/v1781040746/hero-bg-mobile_yz4bkh.mp4"
                type="video/mp4"
              />
            </video>
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/45 to-black/70" />
        </div>

        {/* Bottom edge blend, appears on scroll */}
        <div
          ref={edgeRef}
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-[10%] opacity-0"
          style={{ background: "linear-gradient(to bottom, transparent, var(--bg, #0f0f0f))" }}
        />

        <div className="relative z-10 mx-auto flex w-full max-w-[500px] flex-col items-center px-4 pt-5 text-center">
          <div className="mb-4">
            <ServiceMarquee />
          </div>

          <h1 className="mb-3 font-syne text-[clamp(30px,10vw,66px)] leading-[1.08] text-white">
            <span className="block font-bold tracking-tight">Real Digitizers.</span>
            <span
              className="relative block font-bold tracking-tight"
              style={{ minHeight: "1.1em" }}
            >
              <span
                key={wordIndex}
                className="hero-word inline-block animate-gradient-shimmer whitespace-nowrap bg-gradient-to-r from-[#38BDF8] via-[#C084FC] to-[#FBBF24] bg-clip-text text-transparent"
                style={{ backgroundSize: "200% auto" }}
              >
                {ROTATING_WORDS[wordIndex]}
              </span>
            </span>
          </h1>

          <p className="mb-5 max-w-[340px] text-[14px] leading-relaxed text-white/80">
            Hand-digitized stitch files from{" "}
            <strong className="font-semibold text-white">{SITE_CLAIMS.price.value}</strong>,
            delivered in{" "}
            <strong className="font-semibold text-white">{SITE_CLAIMS.turnaround.value}</strong>.
            Revised free until it runs clean.
          </p>

          <div className="mb-3 flex w-full gap-2">
            <Link href="/upload" className="flex-1">
              <Button
                variant="grad"
                size="md"
                className="w-full !rounded-xl !py-3 !text-sm !font-semibold"
                rightIcon={<Upload size={14} />}
              >
                Free quote
              </Button>
            </Link>
            <a
              href={`https://wa.me/${SITE_INFO.whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 no-underline"
            >
              <Button
                variant="ghost"
                size="md"
                className="w-full !rounded-xl !border-white/30 !bg-white/10 !py-3 !text-sm !font-semibold !text-white"
              >
                WhatsApp
              </Button>
            </a>
          </div>

          <ul className="mb-4 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-white/70">
            {ASSURANCES.map((a) => (
              <li key={a} className="inline-flex items-center gap-1">
                <Check size={12} strokeWidth={2.5} className="text-[#4ADE80]" aria-hidden="true" />
                {a}
              </li>
            ))}
          </ul>

          <ServiceMarquee reverse />
        </div>

        {/* Scroll cue */}
        <div
          ref={cueRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex flex-col items-center gap-0.5 text-white/40"
        >
          <span className="text-[10px] uppercase tracking-[0.2em]">Scroll</span>
          <ChevronDown size={14} className="animate-bounce" />
        </div>
      </div>
    </div>
  );
}
