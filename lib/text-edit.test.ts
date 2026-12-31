import { describe, expect, it } from "vitest";
import { listLines, splitLists, wrapSelection } from "./text-edit";

describe("bold and italic", () => {
  it("wraps the words and keeps them selected", () => {
    const e = wrapSelection("one two three", 4, 7, "**");
    expect(e.text).toBe("one **two** three");
    expect(e.text.slice(e.from, e.to)).toBe("two");
  });

  it("leaves spaces outside the marks", () => {
    expect(wrapSelection("one two three", 3, 8, "*").text).toBe("one *two* three");
  });

  it("takes the mark off again", () => {
    expect(wrapSelection("one **two** three", 6, 9, "**").text).toBe("one two three");
    expect(wrapSelection("one *two* three", 5, 8, "*").text).toBe("one two three");
  });

  it("adds italic to bold instead of breaking it", () => {
    const both = wrapSelection("**two**", 2, 5, "*");
    expect(both.text).toBe("***two***");
    expect(wrapSelection(both.text, both.from, both.to, "*").text).toBe("**two**");
  });
});

describe("lists", () => {
  it("marks every selected line and unmarks them again", () => {
    const on = listLines("a\nb\nc", 0, 3);
    expect(on.text).toBe("- a\n- b\nc");
    expect(listLines(on.text, on.from, on.to).text).toBe("a\nb\nc");
  });

  it("starts a list on an empty line", () => {
    expect(listLines("", 0, 0).text).toBe("- ");
  });
});

describe("published text", () => {
  it("keeps the line above and below a list", () => {
    expect(splitLists("Intro.\n\nCommon formats:\n- AI\n- EPS\nThat is all.")).toEqual([
      "Intro.",
      "Common formats:",
      "- AI\n- EPS",
      "That is all.",
    ]);
  });

  it("leaves ordinary paragraphs, numbers and tables whole", () => {
    for (const text of ["one\ntwo", "1. a\n2. b", "| a | b |\n| - | - |\n| 1 | 2 |"]) {
      expect(splitLists(text)).toEqual([text]);
    }
  });
});
