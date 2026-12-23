import { z } from "zod"
import type { Db, Platform } from "../../platform"
import type { AuditActor } from "../audit"
import { getSettings } from "./queries/getSettings"
import { setSetting } from "./queries/setSetting"
import { registerSetting } from "./registry"
import { resolveSetting } from "./resolveSetting"

const CUSTOMER_EVENTS_KEY = "storefront.customerEvents"

const base = {
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  name: z.string().trim().min(1).max(60),
  /** What the visitor agrees to before it runs. */
  purpose: z.enum(["analytics", "marketing"]),
  enabled: z.boolean(),
}

const pixelSchema = z.discriminatedUnion("kind", [
  z.object({
    ...base,
    kind: z.literal("google"),
    tag: z.string().regex(/^(G|AW)-[A-Z0-9]{4,20}$/),
  }),
  z.object({ ...base, kind: z.literal("meta"), tag: z.string().regex(/^\d{8,20}$/) }),
  /** The shop's own JavaScript; the storefront runs it apart from the page. */
  z.object({ ...base, kind: z.literal("custom"), code: z.string().trim().min(1).max(20_000) }),
])

const customerEventsSchema = z.object({
  /** Off: pixels run at once, for shops whose law asks for no consent. */
  askConsent: z.boolean(),
  pixels: z
    .array(pixelSchema)
    .max(10)
    .refine((pixels) => new Set(pixels.map(({ id }) => id)).size === pixels.length, {
      message: "every pixel needs its own id",
    }),
})
export type CustomerEvents = z.infer<typeof customerEventsSchema>

const DEFAULTS: CustomerEvents = { askConsent: true, pixels: [] }

registerSetting(CUSTOMER_EVENTS_KEY, {
  schema: customerEventsSchema,
  default: DEFAULTS,
  scopes: ["channel"],
})

export async function getCustomerEvents(db: Db, channelId: number): Promise<CustomerEvents> {
  const rows = await getSettings(db, [{ scope: "channel", scopeId: channelId }])
  const parsed = customerEventsSchema.safeParse(
    resolveSetting(CUSTOMER_EVENTS_KEY, rows, channelId),
  )
  return parsed.success ? parsed.data : DEFAULTS
}

/** Replaces the channel's pixels (audited). */
export async function updateCustomerEvents(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  value: CustomerEvents,
  now: number,
  actor: AuditActor,
): Promise<CustomerEvents> {
  const key = CUSTOMER_EVENTS_KEY
  await setSetting(p, { scope: "channel", scopeId: channelId, key, value }, now, actor)
  return value
}
