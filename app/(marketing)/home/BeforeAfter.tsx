"use client";

import { useState } from "react";
import Image from "next/image";
import { MoveHorizontal } from "lucide-react";

const CLOUD = "https://res.cloudinary.com/djoixgojj/image/upload/f_auto,q_auto,w_800";
const SETS = [
  {
    label: "Digitizing",
    before: { src: `${CLOUD}/v1779288234/Before-5_upqe91.webp`, alt: "Original artwork before digitizing" },
    after: { src: `${CLOUD}/v1779288234/After-5_hod7v0.webp`, alt: "The same artwork as a stitch file" },
  },
  {
    label: "Vector art",
    before: { src: `${CLOUD}/v1780366590/Artboard_1_ag0ycx.webp`, alt: "Low-quality image before redrawing" },
    after: { src: `${CLOUD}/v1780366590/Artboard_1_2_uhntgw.webp`, alt: "Clean vector version of the image" },
  },
  {
    label: "Patch design",
    before: { src: `${CLOUD}/v1780368066/Untitled-1_ua0tor.webp`, alt: "Patch concept" },
    after: { src: `${CLOUD}/v1780368068/Untitleduu-1_s7qc6c.webp`, alt: "Finished patch design" },
  },
];

/**
 * Before/after comparison. The control is a real range input laid over the
 * picture, so it works with a mouse, a thumb, the arrow keys and a screen
 * reader. touch-action: pan-y keeps vertical scrolling alive; the previous
 * version called preventDefault on touch and trapped the page under your thumb.
 */
export function BeforeAfter() {
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState(50);
  const set = SETS[active];

  return (
    <div>
      <div role="group" aria-label="Example" className="mb-4 flex flex-wrap gap-2">
        {SETS.map((s, i) => (
          <button
            key={s.label}
            type="button"
            aria-pressed={i === active}
            onClick={() => {
              setActive(i);
              setPos(50);
            }}
            className={`min-h-[44px] rounded-lg border px-4 text-sm font-semibold ${
              i === active
                ? "border-[var(--ink)] bg-[var(--ink)] text-white"
                : "border-[var(--border2)] bg-[var(--surface)] text-[var(--txt2)] hover:border-[var(--border3)]"
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <div className="relative aspect-[4/3] w-full select-none overflow-hidden rounded-2xl bg-[var(--elevated2)] focus-within:ring-2 focus-within:ring-[var(--blue)] focus-within:ring-offset-2">
        <Image src={set.after.src} alt={set.after.alt} fill sizes="(max-width: 1024px) 100vw, 640px" className="object-cover" />
        <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
          <Image src={set.before.src} alt={set.before.alt} fill sizes="(max-width: 1024px) 100vw, 640px" className="object-cover" />
        </div>
        <span className="absolute left-3 top-3 rounded-md bg-[var(--ink)] px-2.5 py-1 text-[12px] font-semibold text-white">
          Before
        </span>
        <span className="absolute right-3 top-3 rounded-md bg-white px-2.5 py-1 text-[12px] font-semibold text-[var(--ink)]">
          After
        </span>
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0" style={{ left: `${pos}%` }}>
          <div className="absolute inset-y-0 -left-px w-0.5 bg-white shadow-[0_0_6px_rgba(0,0,0,0.4)]" />
          <div className="absolute top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[var(--ink)] shadow-lg">
            <MoveHorizontal size={18} />
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={pos}
          onChange={(e) => setPos(Number(e.target.value))}
          aria-label="Compare before and after"
          className="absolute inset-0 m-0 h-full w-full cursor-ew-resize opacity-0 [touch-action:pan-y]"
        />
      </div>
    </div>
  );
}
