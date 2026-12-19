import { describe, expect, it } from "vitest"
import type { CustomerAdminCtx } from "../../types"
import { NOW, setup } from "./__testing__/seed"
import { createSmartGroup, SMART_GROUP_LIMIT } from "./createSmartGroup"
import { listSmartGroups } from "./listSmartGroups"
import { updateSmartGroup } from "./updateSmartGroup"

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

  it("stores, returns and updates the description", async () => {
    const s = await setup()
    const ctx = {
      platform: s.platform,
      actor: { type: "admin", id: "1" },
      requestId: "req",
      now: NOW,
    } as unknown as CustomerAdminCtx
    const created = await createSmartGroup(ctx, { name: "group", description: "First", rule })
    const list = () => listSmartGroups(s.platform, { channelId: s.channelId, now: NOW })
    expect((await list())[0]?.description).toBe("First")

    const updated = await updateSmartGroup(ctx, {
      groupPublicId: created.publicId,
      description: "Second",
    })
    expect(updated.changed).toBe(true)
    expect((await list())[0]?.description).toBe("Second")
  })

  it("treats a rule that differs only in key order as unchanged", async () => {
    const s = await setup()
    const ctx = {
      platform: s.platform,
      actor: { type: "admin", id: "1" },
      requestId: "req",
      now: NOW,
    } as unknown as CustomerAdminCtx
    const nested = {
      any: [{ field: "country", op: "in", value: ["tr"] }],
      all: [{ field: "orders_count", op: ">=", value: 1 }],
    }
    const created = await createSmartGroup(ctx, { name: "group", rule: nested })
    // validateRule rebuilds groups as all/any and leaves in schema key order, so stored JSON is canonical.
    const reordered = {
      all: [{ value: 1, op: ">=", field: "orders_count" }],
      any: [{ value: ["TR"], field: "country", op: "in" }],
    }
    const same = await updateSmartGroup(ctx, { groupPublicId: created.publicId, rule: reordered })
    expect(same.changed).toBe(false)

    const changed = await updateSmartGroup(ctx, {
      groupPublicId: created.publicId,
      rule: { all: [{ field: "orders_count", op: ">=", value: 2 }] },
    })
    expect(changed.changed).toBe(true)
  })
})
