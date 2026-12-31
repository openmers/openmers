import { OFFER_KINDS, type OfferKind, offerTexts } from "@openmers/contract"
import {
  channelStockLocations,
  markets,
  menuItems,
  menus,
  offers,
  paymentMethodChannels,
  paymentMethods,
  products,
  productVariants,
  shippingMethodChannels,
  shippingMethods,
  stockLocations,
} from "@openmers/db"
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm"
import { z } from "zod"
import type { Db, Platform } from "../../platform"
import type { AuditActor } from "../audit"
import { getSettings } from "./queries/getSettings"
import { setSetting } from "./queries/setSetting"
import { registerSetting } from "./registry"
import { resolveSetting } from "./resolveSetting"
import { getStoreLock } from "./storeLock"

const KEY = "storefront.texts"

/** Language → the text as the merchant wrote it → its translation. */
const schema = z.record(z.string(), z.record(z.string(), z.string()))
export type ShopTexts = z.infer<typeof schema>

registerSetting(KEY, { schema, default: {}, scopes: ["channel"] })

export type ShopTextKind =
  | "menu"
  | "shipping"
  | "pickup"
  | "payment"
  | "market"
  | "product"
  | "closed"
  | "offer"
export type ShopText = {
  kind: ShopTextKind
  text: string
  /** Language → translation, only the ones written so far. */
  translations: Record<string, string>
}

/** Translations of the short texts that have no language of their own, such as a menu label. */
export async function loadShopTexts(db: Db, channelId: number): Promise<ShopTexts> {
  const rows = await getSettings(db, [{ scope: "channel", scopeId: channelId }])
  const parsed = schema.safeParse(resolveSetting(KEY, rows, channelId))
  return parsed.success ? parsed.data : {}
}

/** `text` in the shopper's language, else as the merchant wrote it. */
export const shopTextIn = (texts: ShopTexts, lang: string, text: string): string =>
  texts[lang]?.[text] ?? text

/** Read as it is stored: the shipping feature stands on this one. */
const renames = z.object({ rules: z.array(z.object({ title: z.string().optional() })) })

async function renamedMethods(db: Db, channelId: number): Promise<string[]> {
  const rows = await getSettings(db, [{ scope: "channel", scopeId: channelId }])
  const { data } = renames.safeParse(rows.find((row) => row.key === "shipping.options")?.value)
  return data?.rules.flatMap(({ title }) => title ?? []) ?? []
}

const asked = z.object({
  fields: z.array(z.object({ label: z.unknown(), options: z.array(z.string()).optional() })),
})
/** What a product asks its buyer: the choices, and the labels not yet written per language. */
function askedTexts(definition: unknown): string[] {
  const { data } = asked.safeParse(definition)
  return (
    data?.fields.flatMap(({ label, options }) => [
      ...(typeof label === "string" ? [label] : []),
      ...(options ?? []),
    ]) ?? []
  )
}

/** Every such text the shop shows right now, each once, with its translations. */
export async function listShopTexts(db: Db, channelId: number): Promise<ShopText[]> {
  const [saved, labels, shipping, payment, places, market, asks, lock, renamed, tools] =
    await Promise.all([
      loadShopTexts(db, channelId),
      db
        .select({ text: menuItems.label })
        .from(menuItems)
        .innerJoin(menus, eq(menus.id, menuItems.menuId))
        .where(eq(menus.channelId, channelId))
        .orderBy(asc(menus.id), asc(menuItems.id)),
      db
        .select({ name: shippingMethods.name, note: shippingMethods.description })
        .from(shippingMethods)
        .innerJoin(
          shippingMethodChannels,
          eq(shippingMethodChannels.shippingMethodId, shippingMethods.id),
        )
        .where(eq(shippingMethodChannels.channelId, channelId))
        .orderBy(asc(shippingMethods.id)),
      db
        .select({ text: paymentMethods.name })
        .from(paymentMethods)
        .innerJoin(
          paymentMethodChannels,
          eq(paymentMethodChannels.paymentMethodId, paymentMethods.id),
        )
        .where(
          and(eq(paymentMethodChannels.channelId, channelId), eq(paymentMethods.enabled, true)),
        )
        .orderBy(asc(paymentMethods.position), asc(paymentMethods.id)),
      db
        .select({ text: stockLocations.name })
        .from(stockLocations)
        .innerJoin(channelStockLocations, eq(channelStockLocations.locationId, stockLocations.id))
        .where(
          and(
            eq(channelStockLocations.channelId, channelId),
            eq(stockLocations.pickupEnabled, true),
            isNull(stockLocations.deletedAt),
          ),
        )
        .orderBy(asc(stockLocations.id)),
      db
        .select({ text: markets.name })
        .from(markets)
        .where(and(eq(markets.channelId, channelId), eq(markets.enabled, true)))
        .orderBy(asc(markets.position), asc(markets.id)),
      db
        .select({ asks: products.personalization })
        .from(products)
        .where(and(isNotNull(products.personalization), isNull(products.deletedAt)))
        .union(
          db
            .select({ asks: productVariants.personalization })
            .from(productVariants)
            .where(
              and(isNotNull(productVariants.personalization), isNull(productVariants.deletedAt)),
            ),
        ),
      getStoreLock(db, channelId),
      renamedMethods(db, channelId),
      db
        .select({ kind: offers.kind, config: offers.config })
        .from(offers)
        .where(eq(offers.channelId, channelId))
        .orderBy(asc(offers.id)),
    ])
  const found: [ShopTextKind, string | null][] = [
    ...labels.map(({ text }) => ["menu", text] as [ShopTextKind, string]),
    ...shipping.flatMap(({ name, note }): [ShopTextKind, string | null][] => [
      ["shipping", name],
      ["shipping", note],
    ]),
    ...renamed.map((text) => ["shipping", text] as [ShopTextKind, string]),
    ...places.map(({ text }) => ["pickup", text] as [ShopTextKind, string]),
    ...payment.map(({ text }) => ["payment", text] as [ShopTextKind, string]),
    ...market.map(({ text }) => ["market", text] as [ShopTextKind, string]),
    ...asks.flatMap(({ asks }) =>
      askedTexts(asks).map((text) => ["product", text] as [ShopTextKind, string]),
    ),
    ["closed", lock.message],
    ...tools
      .filter(({ kind }) => OFFER_KINDS.includes(kind as OfferKind))
      .flatMap(({ kind, config }) =>
        offerTexts(kind as OfferKind, config).map(
          (text) => ["offer", text] as [ShopTextKind, string],
        ),
      ),
  ]
  const items = new Map<string, ShopText>()
  for (const [kind, text] of found) {
    if (!text || items.has(text)) continue
    const translations = Object.fromEntries(
      Object.entries(saved).flatMap(([lang, own]) => (own[text] ? [[lang, own[text]]] : [])),
    )
    items.set(text, { kind, text, translations })
  }
  return [...items.values()]
}

/** Writes translations into one language (audited); an empty one is taken away. */
export async function saveShopTexts(
  p: Pick<Platform, "db" | "atomic">,
  channelId: number,
  input: { lang: string; items: { text: string; translation: string }[] },
  now: number,
  actor: AuditActor,
): Promise<ShopText[]> {
  const saved = await loadShopTexts(p.db, channelId)
  const own = new Map(Object.entries(saved[input.lang] ?? {}))
  for (const { text, translation } of input.items) {
    if (translation) own.set(text, translation)
    else own.delete(text)
  }
  const value = { ...saved, [input.lang]: Object.fromEntries(own) }
  await setSetting(p, { scope: "channel", scopeId: channelId, key: KEY, value }, now, actor)
  return listShopTexts(p.db, channelId)
}
