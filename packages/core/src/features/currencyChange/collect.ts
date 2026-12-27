import type { SQL } from "drizzle-orm"
import type { AtomicStatement, Db } from "../../platform"
import type { Channel } from "../channels"
import type { Change } from "./amounts"
import type { CurrencyItem } from "./types"

/** The write of one item, run only while `guard` holds. */
export type Write = (guard: SQL) => AtomicStatement
export type Found = { item: CurrencyItem; write: Write }

/** Runs `map` over amounts and notes what each one was and becomes. */
export function convertWith<T>(change: Change | null, map: (change: Change) => T) {
  const before: number[] = []
  const after: number[] = []
  const value = map((amount) => {
    const next = change ? change(amount) : amount
    before.push(amount)
    after.push(next)
    return next
  })
  return { value, before, after: change ? after : null, any: before.some((amount) => amount !== 0) }
}

export type ItemsInput = {
  db: Db
  channel: Pick<Channel, "id" | "publicId" | "isDefault" | "defaultLang">
  from: string
  to: string
  /** `null` while no rate is known. */
  change: Change | null
  now: number
}
