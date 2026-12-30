"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

const PortfolioPreview = dynamic(
  () => import("@/components/portfolio/PortfolioPreview").then((m) => m.PortfolioPreview),
  { ssr: false }
);

/** Loads the portfolio code, data and images only as the visitor gets close. */
export function PortfolioPreviewLazy() {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Height held in advance so the sections below do not jump when it arrives.
  return (
    <div ref={ref} className="min-h-[560px]">
      {near && <PortfolioPreview />}
    </div>
  );
}
