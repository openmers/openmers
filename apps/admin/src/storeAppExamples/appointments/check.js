import { readValue, servicesIn } from "./times.js"

const TEXTS = {
  one: {
    en: "Please order one appointment at a time.",
    tr: "Lütfen her siparişte tek randevu alın.",
  },
  pick: {
    en: "Please pick a time on the product page.",
    tr: "Lütfen ürün sayfasından bir saat seçin.",
  },
  gone: {
    en: "The time you picked is no longer held for you. Please pick one again on the product page.",
    tr: "Seçtiğiniz saatin süresi doldu. Lütfen ürün sayfasından yeniden seçin.",
  },
}

/** Asked right before an order: a service needs a time that is still held for this buyer. */
export default async ({ lines, fields, lang, holdUntil }, { store }) => {
  const refuse = (text) => ({ message: text[lang] ?? text.en, field: "slot" })
  const booked = await servicesIn(store, lines)
  if (booked.length === 0) return null
  if (booked.length > 1 || booked[0].line.quantity !== 1) return refuse(TEXTS.one)
  const picked = readValue(fields.slot)
  if (!picked) return refuse(TEXTS.pick)
  const key = `${booked[0].product}/${picked.start}`
  const slot = await store("records.get", { type: "slot", key })
  if (slot?.data.code !== picked.code || slot.data.order) return refuse(TEXTS.gone)
  // held as long as the order can still be paid, and a little longer for the event that confirms it
  await store("records.update", {
    type: "slot",
    key,
    data: slot.data,
    ifVersion: slot.version,
    expiresAt: Math.max(slot.expiresAt ?? 0, holdUntil + 60 * 60_000),
  })
  return null
}
