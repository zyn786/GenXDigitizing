"use client";

import { Glyph } from "@/components/ui/Glyph";
import { useState } from "react";
import Image from "next/image";
import { ImageOff } from "lucide-react";
import type { PortfolioItem } from "./data";
import { brandAccent, generateBlurPlaceholder } from "./data";

interface PortfolioCardProps {
  item: PortfolioItem;
  index: number;
  onClick: () => void;
  onCategoryClick?: (slug: string) => void;
}

export function PortfolioCard({ item, index, onClick, onCategoryClick }: PortfolioCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [imgError, setImgError] = useState(false);
  const category = item.category;
  const thumbnail = item.images?.find((i: any) => i.isThumbnail || i.sortOrder === -1);
  const firstImage = thumbnail || item.images?.[0];
  const accent = brandAccent(item.accent || category?.color);
  const emoji = category?.emoji || "✦";
  const blurData = generateBlurPlaceholder(accent, firstImage?.blurhash);

  return (
    <article
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={onClick}
      role="button"
      tabIndex={0}
      aria-label={`View ${item.title}`}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className="group relative w-full animate-fade-in-up cursor-pointer select-none overflow-hidden rounded-xl transition-all duration-500"
      style={{
        background: "var(--surface)",
        border: `1px solid ${isHovered ? accent + "30" : "var(--border)"}`,
        boxShadow: isHovered
          ? `0 20px 60px -12px ${accent}20, 0 0 0 1px ${accent}15`
          : "0 1px 2px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.04)",
        animationDelay: `${index * 60}ms`,
        transform: isHovered ? "translateY(-2px)" : "translateY(0)",
      }}
    >
      {/* Image */}
      <div
        className="relative aspect-[4/5] overflow-hidden sm:aspect-[3/4]"
        style={{ background: `${accent}08` }}
      >
        {/* Subtle inner border at bottom of image */}
        <div
          className="absolute inset-x-0 bottom-0 z-[2] h-px opacity-0 transition-opacity duration-500 group-hover:opacity-100"
          style={{ background: `linear-gradient(90deg, transparent, ${accent}40, transparent)` }}
        />

        {firstImage && !imgError ? (
          <>
            <Image
              src={firstImage.url}
              alt={item.title}
              fill
              loading="lazy"
              onError={() => setImgError(true)}
              className="object-cover transition-all duration-700"
              sizes="(max-width: 640px) 82vw, 33vw"
              style={{
                transform: isHovered ? "scale(1.06)" : "scale(1)",
                filter: isHovered ? "brightness(1.05)" : "brightness(1)",
              }}
            />
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <span
                className="text-5xl opacity-30"
                style={{ filter: `drop-shadow(0 0 16px ${accent}40)` }}
              >
                <Glyph e={emoji} />
              </span>
              <span className="text-[10px] font-medium text-[var(--txt3)]">No preview</span>
            </div>
          </div>
        )}

        {/* Image count badge */}
        {item.images.length > 1 && (
          <span className="absolute right-3 top-3 z-[3] rounded-full border border-white/10 bg-black/50 px-2.5 py-1 text-[10px] font-semibold text-white/90">
            +{item.images.length - 1}
          </span>
        )}
      </div>

      {/* Info */}
      <div className="flex flex-col gap-2.5 p-4 sm:p-5">
        <h3 className="line-clamp-2 min-h-[2.5em] font-syne text-sm font-bold leading-[1.25] text-[var(--txt)] transition-colors duration-300 group-hover:text-[#2563EB] sm:text-[15px]">
          {item.title}
        </h3>

        {item.description ? (
          <p className="line-clamp-2 h-[3em] overflow-hidden text-[11px] leading-[1.5] text-[var(--txt2)] sm:text-xs">
            {item.description}
          </p>
        ) : null}

        <div className="mt-auto flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden whitespace-nowrap pt-1">
          {category && (
            <span
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold sm:text-[11px]"
              style={{ background: `${accent}10`, color: accent, border: `1px solid ${accent}20` }}
            >
              <Glyph e={category.emoji} /> {category.name}
            </span>
          )}
          {item.tags &&
            item.tags.slice(0, 2).map((tag: string) => (
              <span
                key={tag}
                className="rounded-md border border-[var(--border)] bg-[var(--elevated)] px-2 py-1 text-[10px] font-medium text-[var(--txt2)] sm:text-[11px]"
              >
                {tag}
              </span>
            ))}
          {item.tags && item.tags.length > 2 && (
            <span className="text-[9px] font-medium text-[var(--txt3)] sm:text-[10px]">
              +{item.tags.length - 2}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
