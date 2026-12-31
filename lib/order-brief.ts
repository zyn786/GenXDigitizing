import { notesText, sizeText } from "@/lib/utils";

export interface OrderBrief {
  /** What the customer filled in, by the label the upload form wrote. */
  fields: Record<string, string>;
  /** Formats asked for per file, when the customer chose them per file. */
  fileFormats: { name: string; format: string }[];
  /** Everything else: the customer's own words. */
  text: string;
}

const LABELS = [
  "Reference",
  "Design",
  "Placement",
  "Format",
  "Speed",
  "Garment",
  "Fabric",
  "Size",
  "Colors",
  "Phone / WhatsApp",
  "ALSO QUOTE FOR",
  "Monthly volume",
  "Coupon",
  "Visitor",
  "UPLOAD FAILED for",
];

/**
 * Orders that came from the upload form keep its answers as lines of text in
 * the notes. This reads them back, so a page can show them as facts.
 *
 * Notes typed by hand are returned untouched, and so is any line that is not
 * recognised: nothing a customer wrote may disappear.
 */
export function orderBrief(notes?: string | null): OrderBrief {
  const all = notesText(notes);
  const brief: OrderBrief = { fields: {}, fileFormats: [], text: all };
  if (!/^Design: /m.test(all) || !/^Placement: /m.test(all)) return brief;

  const words: string[] = [];
  let inNotes = false;
  for (const line of all.split(/\r?\n/)) {
    const file = /^\s*\d+\.\s+(.+?) → requested output: (.+)$/.exec(line);
    if (file) {
      brief.fileFormats.push({ name: file[1], format: file[2].trim() });
      continue;
    }
    if (/^(Uploaded Files|Requested output formats \(per file\)):\s*$/.test(line)) {
      inNotes = false;
      continue;
    }
    if (line.startsWith("Notes: ")) {
      inNotes = true;
      words.push(line.slice(7));
      continue;
    }
    const label = LABELS.find((l) => line.startsWith(`${l}: `));
    // The first one is the form's. A later one is the customer's own sentence.
    if (label && !(label in brief.fields)) {
      inNotes = false;
      brief.fields[label] = line.slice(label.length + 2).trim();
      continue;
    }
    if (line.trim() || inNotes) words.push(line);
  }
  brief.text = words.join("\n").trim();
  return brief;
}

/** "left_chest" as "Left chest". */
export function placementText(value?: string | null): string {
  const words = (value ?? "").replace(/_/g, " ").trim();
  return words && words[0].toUpperCase() + words.slice(1);
}

interface OrderLike {
  design_name?: string | null;
  placement_notes?: string | null;
  width_inches?: string | number | null;
  height_inches?: string | number | null;
  output_format?: string | null;
  additional_formats?: string[] | null;
  color_count?: number | null;
  service_tiers?: { label?: string | null; size_desc?: string | null } | null;
}

export type Fact = [label: string, value: string];

/**
 * What to make, for anyone who opens the order. Holds no contact details:
 * designers see this too, and the customer's phone number is not for them.
 */
export function orderFacts(order: OrderLike) {
  const { fields: asked, fileFormats, text } = orderBrief(order.placement_notes);
  const formats = [order.output_format, ...(order.additional_formats ?? [])].filter(
    Boolean
  ) as string[];
  const same = (a: string, b?: string | null) =>
    a.trim().toLowerCase() === (b ?? "").trim().toLowerCase();
  const known = (format: string) => formats.some((f) => same(f, format));
  const filled = (rows: [string, unknown][]) =>
    rows.filter(([, v]) => v).map(([label, v]): Fact => [label, String(v)]);

  const perFile =
    fileFormats.some((f) => !known(f.format)) || new Set(fileFormats.map((f) => f.format)).size > 1;
  const size = (v?: string | number | null) => (v ? String(v) : null);

  return {
    facts: filled([
      ["Design", order.design_name || asked.Design],
      ["Placement", placementText(asked.Placement)],
      ["Size", sizeText(size(order.width_inches), size(order.height_inches)) || asked.Size],
      ["File formats", formats.join(", ") || asked.Format],
      ...(perFile ? fileFormats.map((f): [string, string] => [f.name, f.format]) : []),
      ["Colors", order.color_count || asked.Colors],
      ["Garment", asked.Garment],
      ["Fabric", asked.Fabric],
      [
        "Service",
        [order.service_tiers?.label, order.service_tiers?.size_desc].filter(Boolean).join(", "),
      ],
    ]),
    /** Where the order no longer says what the customer first asked for. */
    differs: filled([
      [
        "Design in the request",
        order.design_name && asked.Design && !same(asked.Design, order.design_name) && asked.Design,
      ],
      [
        "Format in the request",
        formats.length && asked.Format && !known(asked.Format) && asked.Format,
      ],
    ]),
    /** The upload form's other answers, for us only. */
    asked,
    text,
  };
}

/** The notes without the customer's phone number, which designers do not need. */
export function notesForDesigner(notes?: string | null): string | null {
  return notes?.replace(/^Phone \/ WhatsApp: .*(\r?\n|$)/gm, "") ?? null;
}
