import { outbox } from "@openmers/db"
import { describeOnTargets } from "@openmers/test-utils"
import { eq } from "drizzle-orm"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../features/__testing__/sqlitePlatform"
import { enqueueStatement } from "../features/outbox"
import { defineHandlers } from "./registry"
import { runOutboxOnce } from "./runOutboxOnce"

const NOW = 1_700_000_000_000

describeOnTargets("runOutboxOnce reindex jobs", (getDb) => {
  it("run side by side, one failure leaving the others alone", async () => {
    const p = sqlitePlatform(getDb())
    const job = (publicId: string) =>
      enqueueStatement(
        p.db,
        { publicId, kind: "reindex", event: "product.changed", payload: { product: publicId } },
        NOW,
      )
    await p.atomic([job("evt_1"), job("evt_2"), job("evt_3")])

    let running = 0
    let most = 0
    const handlers = defineHandlers({
      "product.changed": async (current) => {
        most = Math.max(most, ++running)
        await new Promise((resolve) => setTimeout(resolve, 5))
        running--
        if (current.publicId === "evt_2") throw new Error("boom")
      },
    })
    const counters = await runOutboxOnce(p, handlers, { now: NOW })
    expect(counters).toEqual({ claimed: 3, sent: 2, failed: 1, dead: 0 })
    expect(most).toBe(3)
    const [failed] = await p.db.select().from(outbox).where(eq(outbox.publicId, "evt_2"))
    expect(failed).toMatchObject({ status: "failed", lastError: "boom" })
  })
})
