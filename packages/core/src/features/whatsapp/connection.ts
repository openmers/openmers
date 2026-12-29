import { channels, secrets, whatsappConnections } from "@openmers/db"
import { and, eq, inArray } from "drizzle-orm"
import type { AuditActor } from "../audit"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"
import { type DeliveryOptions, shopLink } from "../notify"
import { type SecretRef, setSecret, useSecret } from "../secrets"
import {
  endSession,
  getSession,
  listenTo,
  openSession,
  type Server,
  sessionCode,
  startSession,
} from "./server"
import { type WhatsappCtx, WhatsappError, type WhatsappPlatform } from "./types"

export const WHATSAPP_HOOK_PATH = "/hooks/whatsapp/"

const KEY = "whatsapp.key"
const HOOK = "whatsapp.hook"
const secretOf = (channelId: number, key: string): SecretRef => ({
  scope: "channel",
  scopeId: channelId,
  key,
})

export type WhatsappStatus = {
  /** off: no server; waiting: the code has to be scanned, or the server is starting; on: messages go out. */
  state: "off" | "waiting" | "on" | "error"
  url: string | null
  /** Number the shop writes from. */
  phone: string | null
  /** STOP answers reach the shop. */
  hears: boolean
  /** What the server said, when it says it does not work. */
  problem: string | null
}

const OFF: WhatsappStatus = {
  state: "off",
  url: null,
  phone: null,
  hears: false,
  problem: null,
}

export async function whatsappRow(p: Pick<WhatsappPlatform, "db">, channelId: number) {
  const [row] = await p.db
    .select()
    .from(whatsappConnections)
    .where(eq(whatsappConnections.channelId, channelId))
    .limit(1)
  return row ?? null
}

const PROBLEMS: Readonly<Record<string, string>> = {
  failed: "The phone could not be linked. Disconnect and try again.",
  action_required: "WhatsApp wants a confirmation. Open it on the phone.",
}

/** Whether the shop has a number to write from; says nothing about the phone being online now. */
export const hasWhatsappConnection = async (p: Pick<WhatsappPlatform, "db">, channelId: number) =>
  (await whatsappRow(p, channelId)) !== null

/** Why no marketing message can go out on WhatsApp, in words for the admin; null when it can. */
export async function whatsappBlocker(
  p: Pick<WhatsappPlatform, "db">,
  channelId: number,
  urls: DeliveryOptions["urls"] = {},
): Promise<string | null> {
  if (!(await hasWhatsappConnection(p, channelId))) return "Connect WhatsApp first"
  if (!(await shopLink(p, urls, channelId, "/")))
    return "The shop has no web address yet, so the links would not work"
  return null
}

/** The server of a shop and its session, with the key that is in the vault. */
export async function whatsappServer(
  p: Pick<WhatsappPlatform, "db" | "secrets">,
  channelId: number,
) {
  const row = await whatsappRow(p, channelId)
  if (!row) throw new WhatsappError("INVALID_STATE", "Connect WhatsApp first")
  const key = await useSecret(p, secretOf(channelId, KEY), (value) => value)
  return { server: { url: row.url, key } satisfies Server, sessionId: row.sessionId }
}

export const whatsappHookSecret = (
  p: Pick<WhatsappPlatform, "db" | "secrets">,
  channelId: number,
) => useSecret(p, secretOf(channelId, HOOK), (value) => value)

const audit = (ctx: WhatsappCtx, action: string, url: string) =>
  auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx.actor),
      action: `whatsapp:${action}`,
      entityType: "whatsapp",
      entityPublicId: String(ctx.channelId),
      channelId: ctx.channelId,
      after: { url },
      requestId: ctx.requestId,
    },
    ctx.now,
  )

/** Opens a session on the owner's server; the phone still has to scan the code. */
export async function connectWhatsapp(
  ctx: WhatsappCtx,
  input: { url: string; key: string; shopUrl: string | null },
): Promise<WhatsappStatus> {
  const { platform: p, channelId, now } = ctx
  if (await whatsappRow(p, channelId))
    throw new WhatsappError("INVALID_STATE", "disconnect the other WhatsApp number first")
  const server = { url: input.url.trim().replace(/\/+(api\/?)?$/, ""), key: input.key.trim() }
  if (!/^[\x21-\x7e]{8,500}$/.test(server.key))
    throw new WhatsappError("INVALID_INPUT", "the key is one line without spaces")
  const [channel] = await p.db
    .select({ publicId: channels.publicId })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1)
  if (!channel) throw new WhatsappError("NOT_FOUND", "sales channel not found")
  const name = `openmers-${channel.publicId.replace(/[^a-zA-Z0-9]+/g, "-")}`.slice(0, 50)
  const session = await openSession(p, server, name)
  await startSession(p, server, session.id)

  const secret = crypto.randomUUID() + crypto.randomUUID()
  let hears = false
  if (input.shopUrl) {
    const url = new URL(WHATSAPP_HOOK_PATH + channel.publicId, input.shopUrl).toString()
    // Without it messages still go out; the page says that STOP is not heard.
    hears = await listenTo(p, server, session.id, { url, secret }).then(
      () => true,
      () => false,
    )
  }
  const actor: AuditActor = auditActorOf(ctx.actor)
  await setSecret(p, secretOf(channelId, KEY), server.key, now, actor)
  await setSecret(p, secretOf(channelId, HOOK), secret, now, actor)
  await p.atomic([
    p.db
      .insert(whatsappConnections)
      .values({
        channelId,
        url: server.url,
        sessionId: session.id,
        hears,
        createdAt: now,
        updatedAt: now,
      })
      .toSQL(),
    audit(ctx, "connect", server.url),
  ])
  return whatsappStatus(p, channelId)
}

/** Asks the server how the session is doing. */
export async function whatsappStatus(
  p: WhatsappPlatform,
  channelId: number,
): Promise<WhatsappStatus> {
  const row = await whatsappRow(p, channelId)
  if (!row) return OFF
  const base = { ...OFF, url: row.url, hears: row.hears }
  try {
    const { server, sessionId } = await whatsappServer(p, channelId)
    const session = await getSession(p, server, sessionId)
    if (session.status === "ready")
      return { ...base, state: "on", phone: session.phone ? `+${session.phone}` : null }
    const problem = PROBLEMS[session.status]
    if (problem) return { ...base, state: "error", problem }
    // A server that was restarted waits to be told.
    if (session.status === "created" || session.status === "disconnected")
      await startSession(p, server, sessionId)
    return { ...base, state: "waiting" }
  } catch (error) {
    return { ...base, state: "error", problem: (error as Error).message }
  }
}

/** What the phone scans to link itself, as a PNG data URL; null while there is nothing to scan. */
export async function whatsappCode(p: WhatsappPlatform, channelId: number): Promise<string | null> {
  const { server, sessionId } = await whatsappServer(p, channelId)
  return sessionCode(p, server, sessionId)
}

/** Signs the phone out on the server and forgets it; a server that is gone is no obstacle. */
export async function disconnectWhatsapp(ctx: WhatsappCtx): Promise<void> {
  const { platform: p, channelId } = ctx
  const row = await whatsappRow(p, channelId)
  if (!row) return
  await whatsappServer(p, channelId)
    .then(({ server, sessionId }) => endSession(p, server, sessionId))
    .catch(() => undefined)
  await p.atomic([
    p.db.delete(whatsappConnections).where(eq(whatsappConnections.channelId, channelId)).toSQL(),
    p.db
      .delete(secrets)
      .where(
        and(
          eq(secrets.scope, "channel"),
          eq(secrets.scopeId, channelId),
          inArray(secrets.key, [KEY, HOOK]),
        ),
      )
      .toSQL(),
    audit(ctx, "disconnect", row.url),
  ])
}
