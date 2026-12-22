import { describe, expect, it, vi } from "vitest"
import { createPurgeLater, PURGE_EVENT } from "./purgeLater"

const NOW = 1_700_000_000_000

function setup(outcome: { ok: boolean; retry?: boolean } = { ok: true }) {
  const send = vi.fn(async (_tags: readonly string[]) => outcome)
  const jobs: { event: unknown; tags: unknown; dueIn: number }[] = []
  const queue = { send: vi.fn(async () => {}) }
  const later = createPurgeLater({
    send,
    // The statement only has to be recognised here; the outbox tests cover the row itself.
    db: {
      insert: () => ({
        values: (row: Record<string, unknown>) => ({
          toSQL: () => {
            const { tags } = row.payload as { tags: unknown }
            jobs.push({ event: row.event, tags, dueIn: Number(row.nextAttemptAt) - NOW })
            return { sql: "", params: [] }
          },
        }),
      }),
    } as never,
    atomic: async () => {},
    queue,
    now: () => NOW,
  })
  return { later, send, jobs, queue }
}

describe("createPurgeLater", () => {
  it("sends at once outside a batch, and once for a whole batch", async () => {
    const { later, send } = setup()
    await later.purge(["product:1"])
    expect(send).toHaveBeenCalledTimes(1)

    later.holdPurges()
    await later.purge(["product:2", "catalog"])
    await later.purge(["product:3", "catalog"])
    expect(send).toHaveBeenCalledTimes(1)
    await later.releasePurges(false)
    expect(send).toHaveBeenLastCalledWith(["product:2", "catalog", "product:3"])
    await later.releasePurges(false)
    expect(send).toHaveBeenCalledTimes(2)
  })

  it("lets a busy consumer wait, so the next batches share one request", async () => {
    const { later, send, jobs, queue } = setup()
    later.holdPurges()
    await later.purge(["catalog"])
    await later.releasePurges(true)
    expect(send).not.toHaveBeenCalled()
    expect(jobs).toEqual([{ event: PURGE_EVENT, tags: ["catalog"], dueIn: 15_000 }])
    expect(queue.send).toHaveBeenCalledWith({ type: "outbox" }, { delaySeconds: 16 })
  })

  it("asks again after a refusal that can pass, not after a wrong key", async () => {
    const limited = setup({ ok: false, retry: true })
    await limited.later.purge(["catalog"])
    expect(limited.jobs).toEqual([{ event: PURGE_EVENT, tags: ["catalog"], dueIn: 60_000 }])

    const denied = setup({ ok: false, retry: false })
    await denied.later.purge(["catalog"])
    expect(denied.jobs).toEqual([])
  })
})
