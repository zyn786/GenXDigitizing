export interface PortfolioImage {
  id?: string;
  url: string;
  thumbnailUrl?: string;
  blurhash?: string;
  alt?: string;
  width?: number;
  height?: number;
  sortOrder: number;
  isBefore: boolean;
  /** Real stitched sew-out sample (production proof) */
  isSewout?: boolean;
  isThumbnail?: boolean;
}

export interface PortfolioCategory {
  id: string;
  name: string;
  slug: string;
  emoji: string;
  color: string;
  sortOrder: number;
  count?: number;
}

export interface PortfolioItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  clientName?: string;
  /** Structured case-study fields */
  industry?: string;
  challenge?: string;
  solution?: string;
  result?: string;
  categoryId: string;
  category?: PortfolioCategory;
  stitches?: number;
  colors: number;
  outputFormat: string;
  turnaround: string;
  designSize: string;
  accent: string;
  featured: boolean;
  visible: boolean;
  sortOrder: number;
  tags: string[];
  images: PortfolioImage[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PortfolioResponse {
  items: PortfolioItem[];
  categories: PortfolioCategory[];
}

// Generate blur placeholder — use Cloudinary blurhash if available, fallback to inline SVG
/**
 * Category colours come from the database and some predate the palette
 * (purples, violets, pinks). Map anything in that hue band to brand blue so
 * a card never shows an off-brand accent; on-brand colours pass through.
 */
export function brandAccent(color?: string | null): string {
  const fallback = "#2563EB";
  if (!color) return fallback;
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min;
  if (d < 0.08) return `#${m[1]}`; // greys pass through
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return h >= 245 && h <= 345 ? fallback : `#${m[1]}`;
}

export function generateBlurPlaceholder(color: string, blurhash?: string): string {
  if (blurhash) return blurhash;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" fill="${encodeURIComponent(color)}" opacity="0.3"/></svg>`;
  if (typeof window !== "undefined") {
    return `data:image/svg+xml;base64,${btoa(svg)}`;
  }
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

// Default categories (fallback when DB empty)
export const DEFAULT_CATEGORIES: PortfolioCategory[] = [
  { id: "all", name: "All Work", slug: "all", emoji: "✦", color: "#2563EB", sortOrder: 0 },
  {
    id: "digitizing",
    name: "Embroidery Digitizing",
    slug: "digitizing",
    emoji: "🧵",
    color: "#2563EB",
    sortOrder: 1,
  },
  { id: "vector", name: "Vector Art", slug: "vector", emoji: "✏️", color: "#F97316", sortOrder: 2 },
  {
    id: "patches",
    name: "Patch Design",
    slug: "patches",
    emoji: "🏷️",
    color: "#16A34A",
    sortOrder: 3,
  },
  {
    id: "sewouts",
    name: "Sew-out Samples",
    slug: "sewouts",
    emoji: "🪡",
    color: "#2563EB",
    sortOrder: 4,
  },
];

/** Category slugs the public portfolio surfaces — order drives the filter chips */
export const PORTFOLIO_SLUGS = ["digitizing", "vector", "patches", "sewouts"] as const;

// Sub-categories (tags for admin to assign per project)
export const SUB_CATEGORIES: Record<string, string[]> = {
  digitizing: [
    "Left Chest",
    "Cap",
    "Jacket Back",
    "Sleeve",
    "Puff 3D",
    "Flat",
    "Applique",
    "Full Back",
  ],
  vector: ["Logo", "Mascot", "Illustration", "Typography", "Print-Ready"],
  patches: ["Merit Badge", "Tactical", "PVC-Style", "Name Patch", "Club Patch", "Event Patch"],
  sewouts: ["Cap", "Left Chest", "Jacket Back", "Puff 3D", "Applique", "Towel", "Full Back"],
};

// Fetch portfolio data from API
export async function fetchPortfolio(category?: string, featured?: boolean) {
  const params = new URLSearchParams();
  if (category && category !== "all") params.set("category", category);
  if (featured) params.set("featured", "true");

  const url = `/api/portfolio${params.toString() ? `?${params}` : ""}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to fetch portfolio");
  return res.json() as Promise<PortfolioResponse>;
}
