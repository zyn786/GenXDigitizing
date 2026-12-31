import { notesText } from "@/lib/utils";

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
