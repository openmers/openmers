import type { Platform } from "@openmers/core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { CommerceConfigSource } from "../../commerce/config"
import type { AgentRuntime } from "../../features/agent/runtime"

const mocks = vi.hoisted(() => ({
  started: [] as { agent: Record<string, unknown>; run: { publicId: string } }[],
  updateAgentRun: vi.fn(async () => null),
  executeAgentRun: vi.fn(),
  limitReached: false,
  context: vi.fn(async (): Promise<unknown> => ({})),
}))

vi.mock("@openmers/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openmers/core")>()),
  startCronAgentRuns: async () => mocks.started,
  startEventAgentRuns: async () => mocks.started,
  updateAgentRun: mocks.updateAgentRun,
}))
vi.mock("../../rpc/background", () => ({ backgroundAdminContext: mocks.context }))
vi.mock("./run", () => ({
  executeAgentRun: mocks.executeAgentRun,
  dailyLimitReached: async () => mocks.limitReached,
  DAILY_LIMIT_MESSAGE: "Daily AI limit reached",
}))

const { handleAgentEvent, runAgentCronTick } = await import("./triggers")

const platform = {} as Platform
const commerce = {} as CommerceConfigSource

function setup() {
  const log = vi.fn()
  const runtime = { log } as unknown as AgentRuntime
  mocks.started = [
    { agent: { createdBy: 1, channelId: 1 }, run: { publicId: "run_a" } },
    { agent: { createdBy: 1, channelId: 1 }, run: { publicId: "run_b" } },
  ]
  mocks.executeAgentRun.mockImplementation(async (_ctx, _agent, run: { publicId: string }) => {
    if (run.publicId === "run_a") throw new Error("boom")
    return run
  })
  return { log, runtime }
}

describe("agent triggers", () => {
  beforeEach(() => {
    mocks.updateAgentRun.mockClear()
    mocks.limitReached = false
    mocks.executeAgentRun.mockReset()
    mocks.context.mockReset()
    mocks.context.mockResolvedValue({})
  })

  it("a failing cron run is marked failed and the rest still run", async () => {
    const { log, runtime } = setup()
    expect(await runAgentCronTick(platform, runtime, 1_000, commerce)).toBe(1)
    expect(mocks.executeAgentRun).toHaveBeenCalledTimes(2)
    expect(mocks.updateAgentRun).toHaveBeenCalledWith(
      platform,
      "run_a",
      expect.objectContaining({ status: "failed", summary: "boom" }),
    )
    expect(log).toHaveBeenCalledWith("agent run run_a failed", expect.any(Error))
  })

  it("hands runs over when the job path must not wait for them", async () => {
    const { runtime } = setup()
    const later: (() => Promise<unknown>)[] = []
    const deferred = { ...runtime, defer: (work: () => Promise<unknown>) => later.push(work) }
    expect(await runAgentCronTick(platform, deferred, 1_000, commerce)).toBe(2)
    expect(mocks.executeAgentRun).not.toHaveBeenCalled()
    await later[0]?.()
    expect(mocks.executeAgentRun).toHaveBeenCalledTimes(2)
  })

  it("a failing event run does not stop the remaining event runs", async () => {
    const { runtime } = setup()
    const count = await handleAgentEvent(
      platform,
      runtime,
      {
        event: "order.placed",
        jobPublicId: "job_1",
        payload: { channel: 1, order: "ord_1" },
        now: 1_000,
      },
      commerce,
    )
    expect(count).toBe(1)
    expect(mocks.executeAgentRun.mock.calls[0]?.[4]).toEqual({
      event: "order.placed",
      payload: { channel: 1, order: "ord_1" },
    })
    expect(mocks.executeAgentRun).toHaveBeenCalledTimes(2)
    expect(mocks.updateAgentRun).toHaveBeenCalledTimes(1)
  })

  it("a run without an admin context is marked failed and the rest still run", async () => {
    const { runtime } = setup()
    mocks.executeAgentRun.mockImplementation(async (_ctx, _agent, run) => run)
    mocks.context.mockResolvedValueOnce(null)
    expect(await runAgentCronTick(platform, runtime, 1_000, commerce)).toBe(1)
    expect(mocks.executeAgentRun).toHaveBeenCalledTimes(1)
    expect(mocks.updateAgentRun).toHaveBeenCalledWith(
      platform,
      "run_a",
      expect.objectContaining({ status: "failed", summary: "no admin context" }),
    )
  })

  it("skips cron runs and marks them failed when the daily limit is used up", async () => {
    const { runtime } = setup()
    mocks.limitReached = true
    expect(await runAgentCronTick(platform, runtime, 1_000, commerce)).toBe(0)
    expect(mocks.executeAgentRun).not.toHaveBeenCalled()
    expect(mocks.updateAgentRun).toHaveBeenCalledWith(
      platform,
      "run_a",
      expect.objectContaining({ status: "failed", summary: "Skipped: Daily AI limit reached" }),
    )
  })
})
