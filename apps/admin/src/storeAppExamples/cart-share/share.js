import { change, lasts, linkOf } from "./link.js"

/** Makes the link of a cart. The same items give the same link, so pressing twice makes no second one. */
export default async (input, { store }) => {
  const amounts = new Map()
  for (const { variant, quantity } of Array.isArray(input?.lines) ? input.lines : []) {
    if (typeof variant !== "string" || !/^\w{1,64}$/.test(variant)) throw new Error("Unknown item")
    if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Unknown quantity")
    amounts.set(variant, Math.min((amounts.get(variant) ?? 0) + quantity, 9999))
  }
  if (amounts.size < 1 || amounts.size > 50) throw new Error("A link holds 1 to 50 items")
  const lines = [...amounts].map(([variant, quantity]) => ({ variant, quantity }))

  const text = JSON.stringify([...amounts].sort(([a], [b]) => (a < b ? -1 : 1)))
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  const code = btoa(String.fromCharCode(...new Uint8Array(hash).slice(0, 9)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
  const data = { lines, at: Date.now(), opened: 0, taken: 0 }
  try {
    await store("records.claim", { type: "link", key: code, data, expiresAt: lasts() })
  } catch (error) {
    if (!(await linkOf(store, code))) throw error
    await change(store, code, (link) => ({ data: link.data, expiresAt: lasts() }))
  }
  return { code }
}
