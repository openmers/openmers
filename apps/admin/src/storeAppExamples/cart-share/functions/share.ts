import type { AppFunction } from "@openmers/app"
import { change, type Line, type Link, lasts, linkOf } from "../lib/link"

/** Anyone can send anything here, so every line is looked at. */
function linesOf(sent: unknown): Line[] {
  const amounts = new Map<string, number>()
  for (const { variant, quantity } of Array.isArray(sent) ? (sent as Partial<Line>[]) : []) {
    if (typeof variant !== "string" || !/^\w{1,64}$/.test(variant)) throw new Error("Unknown item")
    if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1) {
      throw new Error("Unknown quantity")
    }
    amounts.set(variant, Math.min((amounts.get(variant) ?? 0) + quantity, 9999))
  }
  if (amounts.size < 1 || amounts.size > 50) throw new Error("A link holds 1 to 50 items")
  return [...amounts].map(([variant, quantity]) => ({ variant, quantity }))
}

/** The same items give the same code, whatever their order. */
async function codeOf(lines: Line[]): Promise<string> {
  const pairs = lines.map(({ variant, quantity }) => [variant, quantity] as const)
  const text = JSON.stringify(pairs.sort(([a], [b]) => (a < b ? -1 : 1)))
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return btoa(String.fromCharCode(...new Uint8Array(hash).slice(0, 9)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
}

/** Makes the link of a cart. Pressing twice makes no second one. */
const share: AppFunction<{ lines?: unknown } | null, { code: string }> = async (
  input,
  { store },
) => {
  const lines = linesOf(input?.lines)
  const code = await codeOf(lines)
  const data: Link = { lines, at: Date.now(), opened: 0, taken: 0 }
  try {
    await store("records.claim", { type: "link", key: code, data, expiresAt: lasts() })
  } catch (error) {
    if (!(await linkOf(store, code))) throw error
    await change(store, code, (link) => ({ data: link.data, expiresAt: lasts() }))
  }
  return { code }
}

export default share
