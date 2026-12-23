// One record per customer: { name, points, orders: { ord_1: 25 }, pending }. Everything about a balance
// changes in one write, so a run that stops half way leaves nothing half done.
const EMPTY = { name: null, points: 0, orders: {}, pending: null }

export const DEFAULTS = { spend: 1000, points: 100, credit: 1000 }

/** `spend`: money for one point. `points` of them become `credit`. Money is in minor units. */
export async function rules(store) {
  const found = await store("records.get", { type: "settings", key: "rules" })
  return found?.data ?? DEFAULTS
}

export async function read(store, customer) {
  const found = await store("records.get", { type: "card", key: customer })
  return found?.data ?? EMPTY
}

/** Applies `edit` to the newest card; when someone else changed it meanwhile it reads again. */
export async function change(store, customer, edit) {
  for (let turn = 0; ; turn += 1) {
    const found = await store("records.get", { type: "card", key: customer })
    const data = edit(found?.data ?? EMPTY)
    if (!data) return found?.data ?? EMPTY
    try {
      if (found) {
        const ifVersion = found.version
        await store("records.update", { type: "card", key: customer, data, ifVersion })
      } else await store("records.claim", { type: "card", key: customer, data })
      return data
    } catch (error) {
      if (turn === 4) throw error
    }
  }
}

/** Pays out what a redemption took from the card. The key makes a second try harmless. */
export async function payOut(store, customer, card) {
  const { pending } = card
  if (!pending) return card
  await store("credit.give", {
    key: pending.id,
    customer,
    amount: pending.credit,
    reason: { en: `${pending.points} points`, tr: `${pending.points} puan` },
  })
  return change(store, customer, (now) =>
    now.pending?.id === pending.id ? { ...now, pending: null } : null,
  )
}
