import {
  loadLiveCode,
  noteFailedRun,
  noteGoodRun,
  type Platform,
  type SmsSendResult,
  type SmsSource,
  smsApp,
} from "@openmers/core"
import { z } from "zod"
import type { CommerceConfigSource } from "../../commerce/config"
import type { SmsConfig } from "../../platform/sms"
import { backgroundAdminContext } from "../../rpc/background"
import { runFunction } from "./runFunction"
import { serviceStates } from "./services"

const answerSchema = z.union([
  z.object({ id: z.string().max(200) }),
  z.object({ refused: z.string().max(500) }),
])

/** Key of the live app that sends text messages: it said it is set up, and a key it needs is still saved. */
export async function readySmsApp(
  platform: Pick<Platform, "db" | "codeRunner">,
): Promise<string | null> {
  const app = platform.codeRunner ? await smsApp(platform) : null
  if (!app) return null
  const states = await serviceStates(platform, app.manifest.services)
  const keys = states.filter(({ key }) => key !== null)
  return keys.length === 0 || keys.some(({ ready }) => ready) ? app.key : null
}

type Message = { idempotencyKey: string; to: string; text: string; kind?: "info" | "marketing" }

/** Hands one message to the app. A failure is noted like any other run, so the owners hear of it. */
async function sendThrough(
  key: string,
  message: Message,
  where: { platform: Platform; now: number; channelId: number; commerce: CommerceConfigSource },
): Promise<SmsSendResult> {
  const { platform, now, channelId } = where
  const app = await loadLiveCode(platform, key)
  const { idempotencyKey: id, to, text, kind = "info" } = message
  const fail = async (error: string): Promise<never> => {
    await noteFailedRun(platform, { key, error, channelId }, now)
    throw new Error(`${key}: ${error}`)
  }
  const context =
    app.appliedByAdminId === null
      ? null
      : await backgroundAdminContext(platform, { ...where, adminUserId: app.appliedByAdminId })
  if (!context) return fail("who applied this app has no access any more; apply it again")
  const { send } = app.manifest.sms ?? { send: "" }
  const result = await runFunction(context, app, {
    name: send,
    input: { id, to, text, kind },
    unattended: true,
  })
  if (!result.ok) return fail(`${send}: ${result.message}`)
  const answer = answerSchema.safeParse(result.output)
  if (!answer.success) return fail(`${send} answered neither { id } nor { refused }`)
  await noteGoodRun(platform, { key, kind: "run" }, now)
  return "id" in answer.data ? { providerId: answer.data.id } : { rejected: answer.data.refused }
}

/** An app that is set up sends the shop's text messages; without one, the module named by the environment. */
export const smsSource =
  (commerce: CommerceConfigSource, module: SmsConfig | undefined): SmsSource =>
  async ({ platform, now, channelId }) => {
    const key = await readySmsApp(platform)
    if (key) {
      const where = { platform, now, channelId, commerce }
      return { send: (message) => sendThrough(key, message, where), marketing: true }
    }
    if (!module) return null
    return { send: (message) => module.sms.send({ ...message, from: module.smsFrom }) }
  }

/** Whether a text message can leave the shop now. */
export const smsReady = async (context: {
  platform: Pick<Platform, "db" | "codeRunner">
  notify?: { sms?: boolean }
}): Promise<boolean> =>
  context.notify?.sms === true || (await readySmsApp(context.platform)) !== null
