import { outbox } from "@openmers/db"
import { describeOnTargets } from "@openmers/test-utils"
import { eq } from "drizzle-orm"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../features/__testing__/sqlitePlatform"
import { enqueueStatement, requeueStuck } from "../features/outbox"
import { OUTBOX_LIMITS } from "../features/outbox/types"
import { defineHandlers } from "./registry"
import { runOutboxOnce } from "./runOutboxOnce"

const NOW = 1_700_000_000_000

describeOnTargets("runOutboxOnce claim refresh", (getDb) => {
  it("skips a waiting row that was requeued while an earlier row ran", async () => {
    const p = sqlitePlatform(getDb())
    await p.atomic(
      ["evt_a", "evt_b"].map((publicId) =>
        enqueueStatement(p.db, { publicId, kind: "notify", payload: {} }, NOW),
      ),
    )
    const seen: string[] = []
    const handlers = defineHandlers({
      notify: async (job) => {
        seen.push(job.publicId)
        // Simulates another tick's sweep running after the claim timeout.
        await requeueStuck(p, { now: NOW + OUTBOX_LIMITS.claimTimeoutMs })
      },
    })

    await runOutboxOnce(p, handlers, { now: NOW })

    expect(seen).toEqual(["evt_a"])
    const [b] = await p.db.select().from(outbox).where(eq(outbox.publicId, "evt_b"))
    expect(b).toMatchObject({ status: "failed", claimedAt: null })
  })
})
