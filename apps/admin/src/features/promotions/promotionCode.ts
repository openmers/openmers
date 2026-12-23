// without the letters and digits people mix up when they type a code
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

/** A code nobody guesses, e.g. `7KQ2M9XTRB4H`. */
export function randomCode(): string {
  return Array.from(
    crypto.getRandomValues(new Uint8Array(12)),
    (byte) => LETTERS[byte % LETTERS.length],
  ).join("")
}
