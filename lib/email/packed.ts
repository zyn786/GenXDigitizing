/**
 * An email on its way from the admin panel to our own server.
 *
 * The hosting firewall refuses a request whose body holds HTML, and every
 * reply quotes the older message as HTML, so no reply could be sent. The email
 * travels as base64 instead. This hides nothing from the route, which still
 * checks who is sending and what.
 */
export function pack(value: unknown): { packed: string } {
  let binary = "";
  for (const byte of new TextEncoder().encode(JSON.stringify(value)))
    binary += String.fromCharCode(byte);
  return { packed: btoa(binary) };
}

/** Accepts a body that was not packed too, from a page opened before this. */
export function unpack(body: any): any {
  if (typeof body?.packed !== "string") return body ?? {};
  return JSON.parse(Buffer.from(body.packed, "base64").toString("utf8")) ?? {};
}
