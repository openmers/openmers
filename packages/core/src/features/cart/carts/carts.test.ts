import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { writeLines } from "../lines/shared"
import { CART_TTL_MS, createCart, updateCart } from "./carts"

const NOW = 1_700_000_000_000
const DAY = 86_400_000

describeOnTargets("cart expiry", (getDb) => {
  it("pushes expires_at forward on every cart mutation", async () => {
    const db = getDb()
    const channelId = Number(
      db
        .prepare(`INSERT INTO channels (public_id, code, default_currency, currencies, langs,
          created_at, updated_at) VALUES ('chn_1', 'c1', 'USD', '["USD"]', '["en"]', ?, ?)`)
        .run(NOW, NOW).lastInsertRowid,
    )
    const platform = sqlitePlatform(db)
    const cartPublicId = await createCart({ platform, now: NOW }, { channelId, currency: "USD" })
    const read = () =>
      db
        .prepare(`SELECT "id", "version", "expires_at" FROM "carts" WHERE "public_id" = ?`)
        .get(cartPublicId) as { id: number; version: number; expires_at: number }

    await updateCart({ platform, now: NOW + 20 * DAY }, { cartPublicId, patch: { email: null } })
    expect(read().expires_at).toBe(NOW + 20 * DAY + CART_TTL_MS)

    const cart = read()
    await writeLines({ platform, now: NOW + 40 * DAY }, cart, [])
    expect(read().expires_at).toBe(NOW + 40 * DAY + CART_TTL_MS)
  })
})
