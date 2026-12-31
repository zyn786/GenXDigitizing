/**
 * The signed-in user and their row in public.users, read together.
 *
 * The database is far from the server, so asking for the user first and the
 * row second costs two long trips. The row is requested at the same time, for
 * the user id written in the session token.
 *
 * That id is only a guess about which row to fetch. auth.getUser() still asks
 * the auth server who this is, and the row is used only when both name the
 * same user. The database also checks the token itself before it answers.
 */
export async function readSignedIn(
  supabase: any,
  columns: string
): Promise<{ user: any; profile: any; error: any }> {
  const token = await sessionToken(supabase);
  const guess = tokenUserId(token);
  const row = (id: string) => supabase.from("users").select(columns).eq("id", id).single();

  const [{ data, error }, early] = await Promise.all([
    // With the token given, the library does not hold its lock during the call.
    // Without it, the row request waits until this one is done.
    token ? supabase.auth.getUser(token) : supabase.auth.getUser(),
    guess ? Promise.resolve(row(guess)).catch(() => null) : null,
  ]);
  const user = data?.user ?? null;
  if (!user) return { user: null, profile: null, error };

  const { data: profile } = early?.data && guess === user.id ? early : await row(user.id);
  return { user, profile: profile ?? null, error: null };
}

/** The access token of the session, renewed first when it has run out. */
async function sessionToken(supabase: any): Promise<string | null> {
  try {
    return (await supabase.auth.getSession()).data.session.access_token || null;
  } catch {
    return null; // Signed out or unreadable. getUser() decides what that means.
  }
}

/** The user id in a token. Not checked, so never grant access on it. */
function tokenUserId(token: string | null): string | null {
  try {
    const payload = token!.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { sub } = JSON.parse(atob(payload));
    return typeof sub === "string" ? sub : null;
  } catch {
    return null;
  }
}
