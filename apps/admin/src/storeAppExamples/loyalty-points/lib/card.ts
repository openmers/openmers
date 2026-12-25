import type { AppStore } from "@openmers/app"

type Pending = { id: string; points: number; credit: number }

/**
 * One record per customer. Everything about a balance changes in one write, so a run that stops half way leaves
 * nothing half done.
 */
export type Card = {
  name: string | null
  points: number
  /** Points each order gave. */
  orders: Record<string, number>
  /** Taken from the points, not paid out yet. */
  pending: Pending | null
}

/** `spend`: money for one point. `points` of them become `credit`. Money is in minor units. */
export type Rules = { spend: number; points: number; credit: number }

const EMPTY: Card = { name: null, points: 0, orders: {}, pending: null }
const DEFAULTS: Rules = { spend: 1000, points: 100, credit: 1000 }

export async function rules(store: AppStore): Promise<Rules> {
  const found = await store<Rules>("records.get", { type: "settings", key: "rules" })
  return found?.data ?? DEFAULTS
}

export async function read(store: AppStore, customer: string): Promise<Card> {
  const found = await store<Card>("records.get", { type: "card", key: customer })
  return found?.data ?? EMPTY
}

/** Applies `edit` to the newest card; when someone else changed it meanwhile it reads again. */
export async function change(
  store: AppStore,
  customer: string,
  edit: (card: Card) => Card | null,
): Promise<Card> {
  for (let turn = 0; ; turn += 1) {
    const found = await store<Card>("records.get", { type: "card", key: customer })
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
export async function payOut(store: AppStore, customer: string, card: Card): Promise<Card> {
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
