import {
  defineHandlers,
  type JobHandler,
  type JobHandlers,
  loadChannels,
  loadLiveCode,
  logError,
  noteFailedRun,
  noteGoodRun,
  PAGES,
  type Platform,
  queueEventRuns,
  queueScheduledRuns,
  SHELL,
  STORE_APP_CHECK,
  STORE_APP_EVENTS,
  STORE_APP_RUN,
  STORE_APP_UPDATE,
  StoreAppError,
  type StoreAppRunPayload,
} from "@openmers/core"
import type { CommerceConfigSource } from "../../commerce/config"
import { backgroundAdminContext } from "../../rpc/background"
import { checkApp } from "./check"
import { runFunction } from "./runFunction"
import { updateFromStore } from "./updateFromStore"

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

/** Puts a new version live when the store has one; answers whether it did, so that the version is checked at once. */
async function takeUpdate(platform: Platform, key: string, now: number): Promise<boolean> {
  const ctx = { platform, now, actor: { type: "system" as const } }
  try {
    const updated = await updateFromStore(ctx, { key, unattended: true })
    if (updated === null || updated.version === null) return false
  } catch (error) {
    // the next hour is soon enough when the store does not answer
    logError(`${key}: could not take an update`, error)
    return false
  }
  await platform.purge([SHELL, PAGES])
  return true
}

/** Runs one queued function; an error puts the row back for the outbox to try again. */
const runQueued =
  (commerce: CommerceConfigSource): JobHandler =>
  async (job, { platform, now }) => {
    const { app: key, run, channelId, input } = job.payload as StoreAppRunPayload
    const isUpdate = run === STORE_APP_UPDATE
    if (isUpdate && !(await takeUpdate(platform, key, now))) return
    const isCheck = isUpdate || run === STORE_APP_CHECK
    const app = await loadLiveCode(platform, key).catch((error) => {
      // switched off since it was queued: nothing left to do
      if (error instanceof StoreAppError && error.code === "NOT_FOUND") return null
      throw error
    })
    if (!app) return
    if (!isCheck && !Object.hasOwn(app.manifest.functions, run)) return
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
    if (isCheck) {
      const [problem] = await checkApp(context, app)
      // once more in a minute, as a single failure may pass; then not before tomorrow
      if (problem && !isUpdate && job.attempts === 0) throw new Error(`${key}: ${problem}`)
      return
    }
    const result = await runFunction(context, app, { name: run, input, unattended: true })
    if (!result.ok) {
      await noteFailedRun(platform, { key, error: `${run}: ${result.message}`, channelId }, now)
      throw new Error(`${key}/${run}: ${result.message}`)
    }
    await noteGoodRun(platform, { key, kind: "run" }, now)
  }

/** Outbox side of the shop's own small apps: events queue runs, and runs are executed. */
export function storeAppHandlers(commerce: CommerceConfigSource): JobHandlers {
  return defineHandlers({
    ...Object.fromEntries(STORE_APP_EVENTS.map((event) => [event, listen])),
    [STORE_APP_RUN]: runQueued(commerce),
  })
}
