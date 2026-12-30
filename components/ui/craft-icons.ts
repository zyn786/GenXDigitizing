import { createLucideIcon } from "lucide-react";

/**
 * Embroidery-specific icons lucide does not ship. Drawn on lucide's 24px grid
 * with its round 2px stroke, so they sit beside lucide icons without looking
 * borrowed. Built with createLucideIcon, so they take the same props
 * (size, strokeWidth, className) as any lucide icon.
 */

/** Thread spool: flanges, wound thread, loose tail. */
export const Spool = createLucideIcon("spool", [
  ["rect", { x: "5", y: "2.5", width: "14", height: "3", rx: "1", key: "top" }],
  ["rect", { x: "5", y: "18.5", width: "14", height: "3", rx: "1", key: "bottom" }],
  ["path", { d: "M7.5 5.5v13M16.5 5.5v13", key: "core" }],
  ["path", { d: "M7.5 9.5h9M7.5 12h9M7.5 14.5h9", key: "wound" }],
  ["path", { d: "M16.5 14.5c2.5 0 3.5 1.2 3.5 3", key: "tail" }],
]);

/** Sewing needle with eye and a short thread. */
export const Needle = createLucideIcon("needle", [
  ["path", { d: "M17.5 3.5a2.12 2.12 0 0 1 3 3L8 19l-4.5 1.5L5 16Z", key: "body" }],
  ["path", { d: "m17 6 1 1", key: "eye" }],
  ["path", { d: "M14 10c-2.5-2-6.5-2-8.5 1", key: "thread" }],
]);

/** Embroidery hoop: two rings and the tension screw. */
export const Hoop = createLucideIcon("hoop", [
  ["circle", { cx: "12", cy: "13.5", r: "8", key: "outer" }],
  ["circle", { cx: "12", cy: "13.5", r: "5", key: "inner" }],
  ["path", { d: "M10 5.5V3h4v2.5", key: "screw" }],
  ["path", { d: "m10 12 4 3m0-3-4 3", key: "stitch" }],
]);

/** Baseball cap in profile: crown, seam, button, brim. */
export const Cap = createLucideIcon("cap", [
  ["path", { d: "M3.5 16a8.5 8.5 0 0 1 17 0", key: "crown" }],
  ["path", { d: "M2 16h17.5a2.5 2.5 0 0 1 2.5 2.5H4.5A2.5 2.5 0 0 1 2 16Z", key: "brim" }],
  ["path", { d: "M12 7.5V6", key: "button" }],
  ["path", { d: "M12 7.5c-1.8 2.2-2.5 5-2.5 8.5", key: "seam" }],
]);

/** Sewn patch: badge with a running-stitch border. */
export const Patch = createLucideIcon("patch", [
  ["rect", { x: "3", y: "4", width: "18", height: "16", rx: "4", key: "badge" }],
  [
    "rect",
    {
      x: "6.5",
      y: "7.5",
      width: "11",
      height: "9",
      rx: "1.5",
      strokeDasharray: "2 2",
      key: "stitch",
    },
  ],
]);

/** Knit beanie: pom-pom, crown, ribbed cuff. */
export const Beanie = createLucideIcon("beanie", [
  ["circle", { cx: "12", cy: "4", r: "1.75", key: "pom" }],
  ["path", { d: "M4.5 15.5a7.5 7.5 0 0 1 15 0", key: "crown" }],
  ["rect", { x: "3", y: "15.5", width: "18", height: "4.5", rx: "1.5", key: "cuff" }],
  ["path", { d: "M7.5 15.5v4.5M12 15.5v4.5M16.5 15.5v4.5", key: "rib" }],
]);

/** Folded towel stack with a hanging fold. */
export const Towel = createLucideIcon("towel", [
  ["rect", { x: "3", y: "4", width: "18", height: "5", rx: "1.5", key: "top" }],
  ["path", { d: "M5 9v9.5A1.5 1.5 0 0 0 6.5 20H15V9", key: "drop" }],
  ["path", { d: "M5 15.5h10", key: "band" }],
]);

/** Jacket: collar, zip, sleeves. */
export const Jacket = createLucideIcon("jacket", [
  ["path", { d: "M9 3 4.5 5.5 2 13l3 1 1-3v10h12V11l1 3 3-1-2.5-7.5L15 3", key: "body" }],
  ["path", { d: "M9 3l3 4 3-4", key: "collar" }],
  ["path", { d: "M12 7v14", key: "zip" }],
]);
