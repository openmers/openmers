import {
  defineHandlers,
  type JobHandler,
  type JobHandlers,
  loadChannels,
  loadLiveCode,
  type Platform,
  queueEventRuns,
  queueScheduledRuns,
  STORE_APP_EVENTS,
  STORE_APP_RUN,
  StoreAppError,
  type StoreAppRunPayload,
} from "@openmers/core"
import type { CommerceConfigSource } from "../../commerce/config"
import { backgroundAdminContext } from "../../rpc/background"
import { runFunction } from "./runFunction"

const mainChannel = async (platform: Platform) => (await loadChannels(platform))[0]

/** Queues the scheduled functions that are due now. */
export async function storeAppClock(platform: Platform, now: number): Promise<void> {
  if (!platform.codeRunner) return
  const channel = await mainChannel(platform)
  if (!channel) return
  await queueScheduledRuns(platform, { channelId: channel.id, timeZone: channel.timezone }, now)
}

const listen: JobHandler = async (job, { platform, now }) => {
  if (!platform.codeRunner) return
  const channel = await mainChannel(platform)
  if (channel) await queueEventRuns(platform, job, { channelId: channel.id }, now)
}

/** Runs one queued function; an error puts the row back for the outbox to try again. */
const runQueued =
  (commerce: CommerceConfigSource): JobHandler =>
  async (job, { platform, now }) => {
    const { app: key, run, channelId, input } = job.payload as StoreAppRunPayload
    const app = await loadLiveCode(platform, key).catch((error) => {
      // switched off since it was queued: nothing left to do
      if (error instanceof StoreAppError && error.code === "NOT_FOUND") return null
      throw error
    })
    if (!app || !Object.hasOwn(app.manifest.functions, run)) return
    const context =
      app.appliedByAdminId === null
        ? null
        : await backgroundAdminContext(platform, {
            adminUserId: app.appliedByAdminId,
            channelId,
            now,
            commerce,
          })
    if (!context) {
      throw new Error(`${key}: who applied this app has no access any more; apply it again`)
    }
    const result = await runFunction(context, app, { name: run, input, unattended: true })
    if (!result.ok) throw new Error(`${key}/${run}: ${result.message}`)
  }

/** Outbox side of the shop's own small apps: events queue runs, and runs are executed. */
export function storeAppHandlers(commerce: CommerceConfigSource): JobHandlers {
  return defineHandlers({
    ...Object.fromEntries(STORE_APP_EVENTS.map((event) => [event, listen])),
    [STORE_APP_RUN]: runQueued(commerce),
  })
}
