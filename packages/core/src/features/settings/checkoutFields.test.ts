import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { describe, expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import {
  CHECKOUT_FIELDS_KEY,
  DEFAULT_CHECKOUT_FIELDS,
  getCheckoutFields,
  missingRequiredCheckoutFields,
  stripHiddenCheckoutFields,
  updateCheckoutFields,
} from "./checkoutFields"
import { getSettings } from "./queries/getSettings"

const NOW = 1_700_000_000_000
const ACTOR = { type: "admin" as const, id: 1 }

function channel(db: Database.Database, code: string): number {
  db.prepare(
    `INSERT INTO channels
       (public_id, code, is_default, default_currency, currencies, default_lang, langs, created_at, updated_at)
     VALUES (?, ?, 0, 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
  ).run(`chn_${code}`, code, NOW, NOW)
  return Number(db.prepare("SELECT id FROM channels WHERE code = ?").pluck().get(code))
}

describe("checkout field validation helpers", () => {
  it("strips hidden fields before validation and reports missing required fields", () => {
    const fields = { ...DEFAULT_CHECKOUT_FIELDS, company: "hidden", phone: "required" } as const
    const stripped = stripHiddenCheckoutFields(
      { company: "ACME", phone: "+15551234567", city: "Berlin" },
      fields,
    )
    expect(stripped).toEqual({ phone: "+15551234567", city: "Berlin" })
    expect(missingRequiredCheckoutFields(stripped, fields)).toEqual([])
    expect(missingRequiredCheckoutFields({ city: "Berlin" }, fields)).toEqual(["phone"])
    expect(
      missingRequiredCheckoutFields({ phone: "   " }, { ...fields, state: "required" }),
    ).toEqual(["phone", "state"])
  })
})

describeOnTargets("checkout fields settings", (getDb) => {
  it("defaults to all optional and stores per channel", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const a = channel(db, "a")
    const b = channel(db, "b")

    expect(await getCheckoutFields(p.db, a)).toEqual(DEFAULT_CHECKOUT_FIELDS)

    const saved = await updateCheckoutFields(
      p,
      a,
      { company: "required", phone: "hidden" },
      NOW,
      ACTOR,
    )
    expect(saved).toEqual({ ...DEFAULT_CHECKOUT_FIELDS, company: "required", phone: "hidden" })
    expect(await getCheckoutFields(p.db, a)).toEqual(saved)
    expect(await getCheckoutFields(p.db, b)).toEqual(DEFAULT_CHECKOUT_FIELDS)

    const rows = await getSettings(p.db, [{ scope: "channel", scopeId: a }])
    expect(rows.find((row) => row.key === CHECKOUT_FIELDS_KEY)?.value).toEqual(saved)
  })

  it("leaves behaviour unchanged when no row exists", async () => {
    const db = getDb()
    const p = sqlitePlatform(db)
    const a = channel(db, "a")
    const saved = await updateCheckoutFields(p, a, {}, NOW, ACTOR)
    expect(saved).toEqual(DEFAULT_CHECKOUT_FIELDS)
  })
})
