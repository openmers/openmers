import { settings } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import { z } from "zod"
import type { Db, Platform } from "../../../platform"
import type { AuditActor } from "../../audit"
import { outsideTarget } from "../../serviceKeys"
import { registerSetting, setSetting } from "../../settings"
import { NotificationAdminError } from "../admin/errors"

const KEY = "email.service"

const configSchema = z.strictObject({
  /** What the admin calls the service. */
  name: z.string().trim().min(1).max(60),
  /** The address mail comes from; its domain is verified at the service. */
  from: z.email().max(254),
  url: z.url({ protocol: /^https$/ }).max(2000),
  headers: z.record(z.string().max(100), z.string().max(4000)),
  /** With `{{to}}`, `{{subject}}` … where the message goes; an object is sent as JSON. */
  body: z.unknown(),
})

/** One POST request that sends one e-mail through an outside service. */
export type MailServiceConfig = z.infer<typeof configSchema>

const stateSchema = z.strictObject({
  active: configSchema.nullable(),
  /** The last one that took a test e-mail; only this one can become active. */
  tried: configSchema.nullable(),
})
export type MailServiceState = z.infer<typeof stateSchema>

const NONE: MailServiceState = { active: null, tried: null }

registerSetting(KEY, { schema: stateSchema, default: NONE, scopes: ["global"] })

export async function loadMailService(db: Db): Promise<MailServiceState> {
  const [row] = await db
    .select({ value: settings.value })
    .from(settings)
    .where(and(eq(settings.scope, "global"), eq(settings.scopeId, 0), eq(settings.key, KEY)))
    .limit(1)
  return stateSchema.safeParse(row?.value).data ?? NONE
}

export type MailServiceSummary = { name: string; from: string; host: string }

export const mailServiceSummary = (config: MailServiceConfig): MailServiceSummary => ({
  name: config.name,
  from: config.from,
  host: new URL(config.url).hostname,
})

/** Names of the saved keys a service is reached with. */
export const mailServiceKeys = (config: MailServiceConfig): string[] =>
  outsideTarget({ ...config, method: "POST" }).keys

/** Checks what the agent wrote before anything is sent with it. */
export function parseMailService(input: unknown): MailServiceConfig {
  const parsed = configSchema.safeParse(input)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    throw new NotificationAdminError("BAD_REQUEST", `${issue?.path.join(".")}: ${issue?.message}`)
  }
  const body = JSON.stringify(parsed.data.body ?? null)
  const missing = ["to", "subject", "html"].find((name) => !body.includes(`{{${name}}}`))
  if (missing) {
    throw new NotificationAdminError("BAD_REQUEST", `the body has no {{${missing}}}`)
  }
  if (mailServiceKeys(parsed.data).length === 0) {
    throw new NotificationAdminError(
      "BAD_REQUEST",
      "no saved key in the request; write {{KEY_NAME}} where the service wants it",
    )
  }
  return parsed.data
}

type Ctx = { platform: Pick<Platform, "db" | "atomic">; now: number; actor: AuditActor }

const save = (ctx: Ctx, value: MailServiceState) =>
  setSetting(ctx.platform, { scope: "global", scopeId: 0, key: KEY, value }, ctx.now, ctx.actor)

export async function keepTriedMailService(ctx: Ctx, tried: MailServiceConfig): Promise<void> {
  await save(ctx, { ...(await loadMailService(ctx.platform.db)), tried })
}

/** From now on the tried service sends the shop's mail. What the caller saw has to match it. */
export async function useMailService(ctx: Ctx, seen: MailServiceSummary): Promise<void> {
  const { tried } = await loadMailService(ctx.platform.db)
  const now = tried && mailServiceSummary(tried)
  if (!now || now.name !== seen.name || now.from !== seen.from || now.host !== seen.host) {
    throw new NotificationAdminError("BAD_REQUEST", "send a test e-mail through this service first")
  }
  await save(ctx, { active: tried, tried: null })
}

/** Back to the sender of the server's own configuration, if it has one. */
export async function stopMailService(ctx: Ctx): Promise<void> {
  await save(ctx, NONE)
}
