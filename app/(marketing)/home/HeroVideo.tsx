"use client";

import { useEffect, useState } from "react";

const BASE = "https://res.cloudinary.com/djoixgojj/video/upload";

/**
 * Background video for large screens only, once the page has finished loading.
 * Phones, data-saver connections and people who ask for less motion keep the
 * still image. The old page downloaded a video on phones, and because the
 * desktop hero was hidden with CSS and not removed, it requested that one too.
 */
export function HeroVideo() {
  const [play, setPlay] = useState(false);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)").matches;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const connection = (navigator as any).connection;
    if (!wide || calm || connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? "")) return;

    let timer: ReturnType<typeof setTimeout>;
    const start = () => {
      timer = setTimeout(() => setPlay(true), 1200);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      clearTimeout(timer);
    };
  }, []);

  if (!play) return null;
  return (
    <video
      aria-hidden="true"
      tabIndex={-1}
      className="absolute inset-0 h-full w-full object-cover"
      data-anim="fade"
      autoPlay
      muted
      loop
      playsInline
    >
      <source src={`${BASE}/q_auto:good,w_1200/v1781040748/hero-bg-desktop_ogydtd.webm`} type="video/webm" />
      <source
        src={`${BASE}/vc_h264,q_auto:good,w_1200/v1781040748/hero-bg-desktop_ogydtd.mp4`}
        type="video/mp4"
      />
    </video>
  );
}
