import { describe, expect, it } from "vitest"
import type { CustomerAdminCtx } from "../../types"
import { NOW, setup } from "./__testing__/seed"
import { createSmartGroup, SMART_GROUP_LIMIT } from "./createSmartGroup"

const rule = { all: [{ field: "orders_count", op: ">=", value: 1 }] }

describe("createSmartGroup", () => {
  it("keeps the limit when two creates race for the last slot", async () => {
    const s = await setup()
    const ctx = {
      platform: s.platform,
      actor: { type: "admin", id: "1" },
      requestId: "req",
      now: NOW,
    } as unknown as CustomerAdminCtx
    for (let i = 1; i < SMART_GROUP_LIMIT; i++) {
      await createSmartGroup(ctx, { name: `group ${i}`, rule })
    }

    const results = await Promise.allSettled(
      ["a", "b"].map((name) => createSmartGroup(ctx, { name, rule })),
    )

    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"])
    const stored = s.conn
      .prepare("SELECT count(*) AS n FROM customer_groups WHERE kind = 'smart'")
      .get() as { n: number }
    expect(stored.n).toBe(SMART_GROUP_LIMIT)
  })
})
