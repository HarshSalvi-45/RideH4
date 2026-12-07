/**
 * Database errors → messages for users.
 * RideH4's database functions raise plain-English messages (for example
 * "Not enough seats on Pune → Satara."), so those are passed through.
 * Anything technical is replaced with a general message.
 */
type PgError = { message?: string; code?: string } | null | undefined;

const SAFE_CODES = new Set(["P0001", "P0002", "42501"]);

export function friendlyDbError(error: PgError): string {
  if (!error) return "Something went wrong. Please try again.";
  const msg = error.message ?? "";
  if (/permission denied/i.test(msg)) return "You don't have permission to do that.";
  if (error.code && SAFE_CODES.has(error.code) && msg && msg.length < 300) return msg;
  if (error.code === "23505") return "That already exists.";
  if (error.code === "23514" || error.code === "22P02") return "Some details aren't valid. Please check and try again.";
  if (/fetch failed|network/i.test(msg)) return "Couldn't reach the database. Check your connection and try again.";
  return "Something went wrong. Please try again.";
}
