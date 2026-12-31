import { describe, expect, it } from "vitest";
import { readSignedIn } from "./signed-in";

const token = (sub: string) => `h.${Buffer.from(JSON.stringify({ sub })).toString("base64url")}.s`;

/** A client whose session names one user and whose auth server may name another. */
function fake(session: string | null, real: string | null) {
  const asked: string[] = [];
  const client = {
    auth: {
      getSession: async () => ({
        data: { session: session ? { access_token: session } : null },
      }),
      getUser: async () => ({
        data: { user: real ? { id: real } : null },
        error: real ? null : { status: 403 },
      }),
    },
    from: () => ({
      select: () => ({
        eq: (_: string, id: string) => (asked.push(id), { single: async () => ({ data: { id } }) }),
      }),
    }),
  };
  return { client, asked };
}

describe("readSignedIn", () => {
  it("reads the row once when the token and the auth server agree", async () => {
    const { client, asked } = fake(token("u1"), "u1");
    expect(await readSignedIn(client, "id")).toMatchObject({
      user: { id: "u1" },
      profile: { id: "u1" },
    });
    expect(asked).toEqual(["u1"]);
  });

  it("never returns the row named by a token that the auth server refuses", async () => {
    const { client } = fake(token("admin"), null);
    expect(await readSignedIn(client, "id")).toEqual({
      user: null,
      profile: null,
      error: { status: 403 },
    });
  });

  it("uses the row of the real user when the token names someone else", async () => {
    const { client } = fake(token("admin"), "u1");
    expect((await readSignedIn(client, "id")).profile).toEqual({ id: "u1" });
  });

  it("works with a missing or broken session", async () => {
    for (const session of [null, "nonsense"]) {
      const { client } = fake(session, "u1");
      expect((await readSignedIn(client, "id")).profile).toEqual({ id: "u1" });
    }
  });
});
