import {
  AGENT_EVENT_TOPICS,
  defineHandlers,
  type JobContext,
  type JobHandlers,
  type OutboxJob,
  type Platform,
  startCronAgentRuns,
  startEventAgentRuns,
  updateAgentRun,
} from "@openmers/core"
import type { CommerceConfigSource } from "../../commerce/config"
import type { AgentRuntime } from "../../features/agent/runtime"
import { backgroundAdminContext } from "../../rpc/background"
import { DAILY_LIMIT_MESSAGE, dailyLimitReached, executeAgentRun } from "./run"

// Existing outbox events wired to event-triggered agents.
export { AGENT_EVENT_TOPICS }

async function executeStarted(
  platform: Platform,
  runtime: AgentRuntime | undefined,
  now: number,
  started: Awaited<ReturnType<typeof startCronAgentRuns>>,
  commerce: CommerceConfigSource,
  trigger?: { event: string; payload: Record<string, unknown> },
): Promise<number> {
  if (!runtime || started.length === 0) return 0
  const { defer } = runtime
  if (defer) {
    defer(() =>
      executeStarted(platform, { ...runtime, defer: undefined }, now, started, commerce, trigger),
    )
    return started.length
  }
  let count = 0
  for (const { agent, run } of started) {
    // One failing run must not leave the remaining started runs stuck in "running".
    try {
      if (await dailyLimitReached(platform, agent.channelId)) {
        await updateAgentRun(platform, run.publicId, {
          status: "failed",
          summary: `Skipped: ${DAILY_LIMIT_MESSAGE}`,
          finishedAt: Date.now(),
        })
        continue
      }
      const context = await backgroundAdminContext(platform, {
        adminUserId: agent.createdBy,
        channelId: agent.channelId,
        now,
        commerce,
      })
      if (!context) throw new Error("no admin context")
      await executeAgentRun(context, agent, run, runtime, trigger)
      count += 1
    } catch (error) {
      runtime.log?.(`agent run ${run.publicId} failed`, error)
      await updateAgentRun(platform, run.publicId, {
        status: "failed",
        summary: error instanceof Error ? error.message.slice(0, 500) : "agent run failed",
        finishedAt: Date.now(),
      }).catch((markError: unknown) =>
        runtime.log?.(`agent run ${run.publicId} not marked failed`, markError),
      )
    }
  }
  return count
}

/** Starts runs for cron agents matching the current UTC minute and executes them when a runtime exists. */
export async function runAgentCronTick(
  platform: Platform,
  runtime: AgentRuntime | undefined,
  now: number,
  commerce: CommerceConfigSource,
): Promise<number> {
  const started = await startCronAgentRuns(platform, now)
  return executeStarted(platform, runtime, now, started, commerce)
}

/** Starts runs for enabled event agents subscribed to one outbox event and executes them. */
export async function handleAgentEvent(
  platform: Platform,
  runtime: AgentRuntime | undefined,
  input: { event: string; jobPublicId: string; payload: Record<string, unknown>; now: number },
  commerce: CommerceConfigSource,
): Promise<number> {
  const channel = input.payload.channel
  if (typeof channel !== "number") return 0
  const started = await startEventAgentRuns(platform, {
    event: input.event,
    jobPublicId: input.jobPublicId,
    now: input.now,
    channelId: channel,
  })
  return executeStarted(platform, runtime, input.now, started, commerce, {
    event: input.event,
    payload: input.payload,
  })
}

/** Outbox handlers for the existing domain events event-triggered agents can subscribe to. */
export function agentEventHandlers(
  runtime: AgentRuntime | undefined,
  commerce: CommerceConfigSource,
): JobHandlers {
  const handlers = Object.fromEntries(
    AGENT_EVENT_TOPICS.map((event) => [
      event,
      async (job: OutboxJob, ctx: JobContext) => {
        await handleAgentEvent(
          ctx.platform,
          runtime,
          {
            event,
            jobPublicId: job.publicId,
            payload: job.payload,
            now: ctx.now,
          },
          commerce,
        )
      },
    ]),
  )
  return defineHandlers(handlers)
}
