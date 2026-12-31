/** Text changes behind the Bold, Italic and List buttons of the blog editor. */

export interface Edit {
  text: string;
  /** What is selected afterwards. */
  from: number;
  to: number;
}

/** Puts a mark around the selected words, or takes it off if it is there. */
export function wrapSelection(text: string, from: number, to: number, mark: string): Edit {
  // Marks do not work with a space inside them, so leave outer spaces out.
  const picked = text.slice(from, to);
  const start = from + (picked.length - picked.trimStart().length);
  const end = Math.max(start, to - (picked.length - picked.trimEnd().length));
  const n = mark.length;
  const before = text.slice(0, start);
  const words = text.slice(start, end);
  const after = text.slice(end);

  const stars = (s: string, at: "start" | "end") =>
    (at === "end" ? /\*+$/.exec(s) : /^\*+/.exec(s))?.[0].length ?? 0;
  const around = Math.min(stars(before, "end"), stars(after, "start"));
  // 1 star is italic, 2 are bold, 3 are both.
  if (n === 1 ? around === 1 || around === 3 : around >= 2) {
    return {
      text: before.slice(0, -n) + words + after.slice(n),
      from: start - n,
      to: end - n,
    };
  }
  return { text: before + mark + words + mark + after, from: start + n, to: end + n };
}

/** Turns the selected lines into a list, or back into plain lines. */
export function listLines(text: string, from: number, to: number): Edit {
  const start = text.lastIndexOf("\n", from - 1) + 1;
  const next = text.indexOf("\n", Math.max(from, to));
  const end = next < 0 ? text.length : next;
  const lines = text.slice(start, end).split("\n");
  const all = lines.filter((l) => l.trim());
  const isList = all.length > 0 && all.every((l) => /^[-•]\s/.test(l));
  const block = lines
    .map((l) =>
      isList
        ? l.replace(/^[-•]\s+/, "")
        : l.trim() || lines.length === 1
          ? `- ${l.replace(/^[-•]\s+/, "")}`
          : l
    )
    .join("\n");
  return {
    text: text.slice(0, start) + block + text.slice(end),
    from: start,
    to: start + block.length,
  };
}

/**
 * Splits a paragraph where a list starts or ends. A line right above or below
 * a list used to be left out of the published post.
 */
export function splitLists(body: string): string[] {
  const kind = (line: string) =>
    /^[-•]\s/.test(line) ? "bullet" : /^\d+\.\s/.test(line) ? "number" : "text";
  const out: string[] = [];
  for (const block of body.split(/\n{2,}/)) {
    let last = "";
    for (const line of block.split("\n")) {
      const now = kind(line);
      if (last === now) out[out.length - 1] += `\n${line}`;
      else out.push(line);
      last = now;
    }
  }
  return out;
}
