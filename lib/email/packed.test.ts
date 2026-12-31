import { describe, expect, it } from "vitest";
import { pack, unpack } from "./packed";

describe("pack", () => {
  it("brings an email through unchanged and without readable HTML", () => {
    const mail = {
      to: "dana@shop.com",
      message: '<blockquote style="margin:0">Größe 5″ 🧵</blockquote>',
      references: "<a@localhost>",
    };
    const sent = JSON.stringify(pack(mail));
    expect(sent).not.toMatch(/[<>]|localhost|style/);
    expect(unpack(JSON.parse(sent))).toEqual(mail);
  });

  it("still reads a body that was not packed", () => {
    expect(unpack({ to: "a@b.co" })).toEqual({ to: "a@b.co" });
    expect(unpack(null)).toEqual({});
  });
});
