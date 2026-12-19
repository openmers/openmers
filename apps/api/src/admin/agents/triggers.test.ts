import type { Platform } from "@openmers/core"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { AgentRuntime } from "../../features/agent/runtime"

const mocks = vi.hoisted(() => ({
  started: [] as { agent: Record<string, unknown>; run: { publicId: string } }[],
  updateAgentRun: vi.fn(async () => null),
  executeAgentRun: vi.fn(),
}))

vi.mock("@openmers/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@openmers/core")>()),
  startCronAgentRuns: async () => mocks.started,
  startEventAgentRuns: async () => mocks.started,
  updateAgentRun: mocks.updateAgentRun,
}))
vi.mock("../../rpc/background", () => ({ backgroundAdminContext: async () => ({}) }))
vi.mock("./run", () => ({ executeAgentRun: mocks.executeAgentRun }))

const { handleAgentEvent, runAgentCronTick } = await import("./triggers")

const platform = {} as Platform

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
    mocks.executeAgentRun.mockReset()
  })

  it("a failing cron run is marked failed and the rest still run", async () => {
    const { log, runtime } = setup()
    expect(await runAgentCronTick(platform, runtime, 1_000)).toBe(1)
    expect(mocks.executeAgentRun).toHaveBeenCalledTimes(2)
    expect(mocks.updateAgentRun).toHaveBeenCalledWith(
      platform,
      "run_a",
      expect.objectContaining({ status: "failed", summary: "boom" }),
    )
    expect(log).toHaveBeenCalledWith("agent run run_a failed", expect.any(Error))
  })

  it("a failing event run does not stop the remaining event runs", async () => {
    const { runtime } = setup()
    const count = await handleAgentEvent(platform, runtime, {
      event: "order.placed",
      jobPublicId: "job_1",
      payload: {},
      now: 1_000,
    })
    expect(count).toBe(1)
    expect(mocks.executeAgentRun).toHaveBeenCalledTimes(2)
    expect(mocks.updateAgentRun).toHaveBeenCalledTimes(1)
  })
})
