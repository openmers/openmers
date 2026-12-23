import { clock, offered, readValue, slotValue } from "./times.js"

const HOLD_MS = 15 * 60_000
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

/** Keeps a time for a visitor while they check out. Of two at the same moment one gets it. */
export default async (input, { store }) => {
  const product = String(input?.product ?? "")
  const start = String(input?.start ?? "")
  const service = await store("records.get", { type: "service", key: product })
  if (!service || !offered(service.data, await clock(store)).includes(start)) {
    throw new Error("This time is not offered")
  }
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  const code = Array.from(bytes, (byte) => LETTERS[byte % 32]).join("")
  try {
    await store("records.claim", {
      type: "slot",
      key: `${product}/${start}`,
      data: { code },
      expiresAt: Date.now() + HOLD_MS,
    })
  } catch {
    return { taken: true }
  }
  // the time picked before is free again, if this visitor really held it
  const before = readValue(input.before)
  if (before) {
    const key = `${product}/${before.start}`
    const held = await store("records.get", { type: "slot", key })
    if (held?.data.code === before.code && !held.data.order) {
      await store("records.remove", { type: "slot", key })
    }
  }
  return { value: slotValue(start, code) }
}
