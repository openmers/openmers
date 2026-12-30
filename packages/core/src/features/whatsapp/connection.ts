import { channels, secrets, whatsappAccounts, whatsappSends, whatsappTemplates } from "@openmers/db"
import { and, desc, eq, gt, inArray } from "drizzle-orm"
import { z } from "zod"
import { hmacHex } from "../apps"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"
import { type SecretRef, setSecret, useSecret } from "../secrets"
import { graph, metaId } from "./graph"
import { listen, type WhatsappKeys } from "./listen"
import { type WhatsappCtx, WhatsappError, type WhatsappPlatform } from "./types"

export const WHATSAPP_HOOK_PATH = "/hooks/whatsapp/"

const TOKEN = "whatsapp.token"
const APP_SECRET = "whatsapp.app_secret"
const DAY_MS = 86_400_000
const secretOf = (channelId: number, key: string): SecretRef => ({
  scope: "channel",
  scopeId: channelId,
  key,
})

export type WhatsappStatus = {
  /** error: Meta does not take the key any more, or cannot be reached. */
  state: "off" | "on" | "error"
  /** Number the shop writes from, and the name Meta shows for it. */
  phone: string | null
  name: string | null
  /** STOP answers reach the shop. */
  hears: boolean
  problem: string | null
  /** Why the last message that did not arrive today failed. */
  failure: string | null
}

const OFF: WhatsappStatus = {
  state: "off",
  phone: null,
  name: null,
  hears: false,
  problem: null,
  failure: null,
}

type Vault = Pick<WhatsappPlatform, "db" | "secrets">

export async function whatsappRow(p: Pick<WhatsappPlatform, "db">, channelId: number) {
  const [row] = await p.db
    .select()
    .from(whatsappAccounts)
    .where(eq(whatsappAccounts.channelId, channelId))
    .limit(1)
  return row ?? null
}

/** Whether the shop has a number to write from; says nothing about Meta answering now. */
export const hasWhatsappConnection = async (p: Pick<WhatsappPlatform, "db">, channelId: number) =>
  (await whatsappRow(p, channelId)) !== null

/** The number of a shop with the key that is in the vault. */
export async function whatsappAccount(p: Vault, channelId: number) {
  const row = await whatsappRow(p, channelId)
  if (!row) throw new WhatsappError("INVALID_STATE", "Connect WhatsApp first")
  const token = await useSecret(p, secretOf(channelId, TOKEN), (value) => value)
  return { ...row, token }
}

export const whatsappAppSecret = (p: Vault, channelId: number) =>
  useSecret(p, secretOf(channelId, APP_SECRET), (value) => value)

/** What Meta has to say when it asks whether the address for its reports is ours. */
export const verifyToken = async (p: Vault, channelId: number) =>
  hmacHex(await whatsappAppSecret(p, channelId), `verify:${channelId}`)

const audit = (ctx: WhatsappCtx, action: string, phone: string) =>
  auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx.actor),
      action: `whatsapp:${action}`,
      entityType: "whatsapp",
      entityPublicId: String(ctx.channelId),
      channelId: ctx.channelId,
      after: { phone },
      requestId: ctx.requestId,
    },
    ctx.now,
  )

const number = z.object({
  id: z.string(),
  display_phone_number: z.string(),
  verified_name: z.string().nullish(),
})

/** Keeps the keys of the owner's Meta app once Meta took them. */
export async function connectWhatsapp(
  ctx: WhatsappCtx,
  input: WhatsappKeys & { shopUrl: string | null },
): Promise<WhatsappStatus> {
  const { platform: p, channelId, now } = ctx
  if (await whatsappRow(p, channelId))
    throw new WhatsappError("INVALID_STATE", "disconnect the other WhatsApp number first")
  const [token, appSecret] = [input.token.trim(), input.appSecret.trim()]
  if (![token, appSecret].every((key) => /^[\x21-\x7e]{16,1000}$/.test(key)))
    throw new WhatsappError("INVALID_INPUT", "a key is one line without spaces")
  const keys = {
    phoneId: input.phoneId.trim(),
    accountId: input.accountId.trim(),
    token,
    appSecret,
  }
  if (![keys.phoneId, keys.accountId].every((id) => metaId.safeParse(id).success))
    throw new WhatsappError("INVALID_INPUT", "the ids have only digits")
  const [channel] = await p.db
    .select({ publicId: channels.publicId })
    .from(channels)
    .where(eq(channels.id, channelId))
    .limit(1)
  if (!channel) throw new WhatsappError("NOT_FOUND", "sales channel not found")

  const { data } = await graph(
    p,
    token,
    `${keys.accountId}/phone_numbers?fields=id,display_phone_number,verified_name&limit=100`,
    z.object({ data: z.array(number) }),
  )
  const found = data.find((one) => one.id === keys.phoneId)
  if (!found)
    throw new WhatsappError("INVALID_INPUT", "this WhatsApp Business account has no such number")
  const app = z.object({ id: metaId })
  const { id: appId } = await graph(p, token, "app?fields=id", app)
  await graph(p, `${appId}|${appSecret}`, `${appId}?fields=id`, app).catch((error: Error) => {
    if (error instanceof WhatsappError && error.code === "INVALID_INPUT")
      throw new WhatsappError("INVALID_INPUT", "the app secret does not belong to the access key")
    throw error
  })

  const actor = auditActorOf(ctx.actor)
  await setSecret(p, secretOf(channelId, TOKEN), token, now, actor)
  await setSecret(p, secretOf(channelId, APP_SECRET), appSecret, now, actor)
  const phone = found.display_phone_number
  const { phoneId, accountId } = keys
  // First the row: Meta calls the address back at once, and that looks here.
  await p.atomic([
    p.db
      .insert(whatsappAccounts)
      .values({
        channelId,
        phoneId,
        accountId,
        appId,
        phone,
        hears: false,
        createdAt: now,
        updatedAt: now,
      })
      .toSQL(),
    audit(ctx, "connect", phone),
  ])
  if (input.shopUrl) {
    const url = new URL(WHATSAPP_HOOK_PATH + channel.publicId, input.shopUrl).toString()
    // Without it messages still go out; the page says that STOP is not heard.
    await listen(p, keys, appId, { url, word: await verifyToken(p, channelId) }).then(
      () =>
        p.db
          .update(whatsappAccounts)
          .set({ hears: true })
          .where(eq(whatsappAccounts.channelId, channelId)),
      (error: Error) => console.warn(`[whatsapp] no reports: ${error.message}`),
    )
  }
  return whatsappStatus(p, channelId, now)
}

/** Asks Meta whether the number still works for us. */
export async function whatsappStatus(
  p: WhatsappPlatform,
  channelId: number,
  now: number,
): Promise<WhatsappStatus> {
  const row = await whatsappRow(p, channelId)
  if (!row) return OFF
  const [failed] = await p.db
    .select({ error: whatsappSends.error })
    .from(whatsappSends)
    .where(
      and(
        eq(whatsappSends.channelId, channelId),
        eq(whatsappSends.status, "failed"),
        gt(whatsappSends.createdAt, now - DAY_MS),
      ),
    )
    .orderBy(desc(whatsappSends.createdAt), desc(whatsappSends.id))
    .limit(1)
  const base = { ...OFF, phone: row.phone, hears: row.hears, failure: failed?.error ?? null }
  try {
    const { token, phoneId } = await whatsappAccount(p, channelId)
    const path = `${phoneId}?fields=id,display_phone_number,verified_name`
    const { verified_name } = await graph(p, token, path, number)
    return { ...base, state: "on", name: verified_name ?? null }
  } catch (error) {
    return { ...base, state: "error", problem: (error as Error).message }
  }
}

/** Forgets the number and its keys. Meta keeps the texts it approved. */
export async function disconnectWhatsapp(ctx: WhatsappCtx): Promise<void> {
  const { platform: p, channelId } = ctx
  const row = await whatsappRow(p, channelId)
  if (!row) return
  await p.atomic([
    p.db.delete(whatsappTemplates).where(eq(whatsappTemplates.channelId, channelId)).toSQL(),
    p.db.delete(whatsappAccounts).where(eq(whatsappAccounts.channelId, channelId)).toSQL(),
    p.db
      .delete(secrets)
      .where(
        and(
          eq(secrets.scope, "channel"),
          eq(secrets.scopeId, channelId),
          inArray(secrets.key, [TOKEN, APP_SECRET]),
        ),
      )
      .toSQL(),
    audit(ctx, "disconnect", row.phone),
  ])
}
