import { z } from "zod"
import type { Db, Platform } from "../../platform"
import type { AuditActor } from "../audit"
import { getSettings } from "./queries/getSettings"
import { setSetting } from "./queries/setSetting"
import { registerSetting } from "./registry"
import { resolveSetting } from "./resolveSetting"

const KEY = "storefront.addresses"
const schema = z.object({
  /** Products and collections stand right behind the domain, without `/products/` before them. */
  short: z.boolean(),
})
export type AddressSettings = z.infer<typeof schema>
const LONG: AddressSettings = { short: false }

registerSetting(KEY, { schema, default: LONG, scopes: ["channel"] })

export async function getAddressSettings(db: Db, channelId: number): Promise<AddressSettings> {
  const rows = await getSettings(db, [{ scope: "channel", scopeId: channelId }])
  const parsed = schema.safeParse(resolveSetting(KEY, rows, channelId))
  return parsed.success ? parsed.data : LONG
}

/** Audited. The addresses of the other kind lead to the new ones by themselves. */
export async function updateAddressSettings(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  value: AddressSettings,
  now: number,
  actor: AuditActor,
): Promise<AddressSettings> {
  await setSetting(p, { scope: "channel", scopeId: channelId, key: KEY, value }, now, actor)
  return value
}
