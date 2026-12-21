import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../__testing__/sqlitePlatform"
import { loadChannels } from "../channels"
import { createMarket, deleteMarket, updateMarket } from "./crud"

const NOW = 1_700_000_000_000

describeOnTargets("markets audit", (getDb) => {
  it("writes one audit row per create, update and delete", async () => {
    const db = getDb()
    db.prepare(
      `INSERT INTO channels
         (public_id, code, default_currency, currencies, default_lang, langs, created_at, updated_at)
       VALUES ('chn_main', 'main', 'USD', '["USD"]', 'en', '["en"]', ?, ?)`,
    ).run(NOW, NOW)
    const platform = sqlitePlatform(db)
    const channel = (await loadChannels(platform))[0]!
    const ctx = { platform, channel, now: NOW, requestId: "req_audit" }
    const market = await createMarket(ctx, { name: "US", currency: "USD", lang: "en" })
    await updateMarket(ctx, market.id, { enabled: false })
    await deleteMarket(ctx, market.id)
    const rows = db
      .prepare("SELECT action, entity_public_id AS id FROM audit_log ORDER BY seq")
      .all() as { action: string; id: string }[]
    expect(rows).toEqual([
      { action: "markets:create", id: market.id },
      { action: "markets:update", id: market.id },
      { action: "markets:delete", id: market.id },
    ])
  })
})
