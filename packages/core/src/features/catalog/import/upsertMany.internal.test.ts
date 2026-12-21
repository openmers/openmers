import { afterEach, describe, expect, it } from "vitest"
import { closeAll, entry, prepare, statuses } from "./__testing__/upsertMany.fixtures"
import { upsertMany } from "./upsertMany"

afterEach(closeAll)

describe("upsertMany internal errors", () => {
  it("reports an unknown error on one entry as INTERNAL and keeps the written rows", async () => {
    const { ctx, rows } = await prepare()
    const broken = entry("Bad", "bad", "BAD-1")
    Object.defineProperty(broken, "variants", {
      get() {
        throw new Error("D1_ERROR: boom")
      },
    })
    const results = await upsertMany(ctx, [entry("A", "a", "A-1"), broken, entry("C", "c", "C-1")])
    expect(statuses(results)).toEqual(["created", "INTERNAL", "created"])
    expect(rows("products")).toBe(2)
  })
})
