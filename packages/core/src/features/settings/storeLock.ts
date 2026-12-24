import { z } from "zod"
import type { Db, Platform } from "../../platform"
import type { AuditActor } from "../audit"
import { generateToken, hashToken } from "../ids"
import { getSettings } from "./queries/getSettings"
import { setSetting } from "./queries/setSetting"
import { registerSetting } from "./registry"
import { resolveSetting } from "./resolveSetting"

const KEY = "storefront.lock"

const schema = z.object({
  closed: z.boolean(),
  /** What a visitor reads instead of the shop; "" shows a plain sentence. */
  message: z.string().trim().max(500),
  /** `salt:hash`; "" lets nobody in. */
  password: z.string(),
})
type Stored = z.infer<typeof schema>
const OPEN: Stored = { closed: false, message: "", password: "" }

registerSetting(KEY, { schema, default: OPEN, scopes: ["channel"] })

export type StoreLock = { closed: boolean; message: string; hasPassword: boolean }

async function load(db: Db, channelId: number): Promise<Stored> {
  const rows = await getSettings(db, [{ scope: "channel", scopeId: channelId }])
  const parsed = schema.safeParse(resolveSetting(KEY, rows, channelId))
  return parsed.success ? parsed.data : OPEN
}

const view = ({ closed, message, password }: Stored): StoreLock => ({
  closed,
  message,
  hasPassword: password !== "",
})

export const getStoreLock = async (db: Db, channelId: number): Promise<StoreLock> =>
  view(await load(db, channelId))

/** Closes or opens the shop to visitors (audited). An empty `password` takes it away. */
export async function updateStoreLock(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  patch: { closed?: boolean; message?: string; password?: string },
  now: number,
  actor: AuditActor,
): Promise<StoreLock> {
  const { password, ...rest } = patch
  const value = { ...(await load(p.db, channelId)), ...rest }
  if (password !== undefined) {
    const salt = generateToken("")
    value.password = password === "" ? "" : `${salt}:${await hashToken(`${salt}:${password}`)}`
  }
  await setSetting(p, { scope: "channel", scopeId: channelId, key: KEY, value }, now, actor)
  return view(value)
}

/** What a visitor who knew the password keeps; a new password makes it worthless. */
const passOf = (stored: Stored) => hashToken(`pass:${stored.password}`)

/** The visitor's pass for the right password, else `null`. */
export async function openStoreLock(
  db: Db,
  channelId: number,
  password: string,
): Promise<string | null> {
  const stored = await load(db, channelId)
  const [salt, hash] = stored.password.split(":")
  if (!salt || hash !== (await hashToken(`${salt}:${password}`))) return null
  return passOf(stored)
}

export async function isStorePass(db: Db, channelId: number, pass: string): Promise<boolean> {
  const stored = await load(db, channelId)
  return stored.password !== "" && pass === (await passOf(stored))
}
