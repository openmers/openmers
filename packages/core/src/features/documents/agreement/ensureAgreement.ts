import { channels, customers, orderAgreements, orders } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { hashToken } from "../../ids"
import { getOrder } from "../../orders"
import { loadShopValues } from "../../pages/legal/variables/shopValues"
import { loadStoreBrand } from "../../settings"
import { acceptedText } from "./acceptedText"
import { salesAgreementHtml } from "./salesAgreementHtml"

export type Agreement = { html: string; filename: string }

/**
 * The order's sales agreement: read back if it was written before, else written now from the order and
 * the pre-contract information and sales agreement the buyer accepted. `null` when the shop had
 * neither at that time.
 */
export async function ensureAgreement(
  ctx: { platform: Platform; now: number },
  orderPublicId: string,
): Promise<Agreement | null> {
  const p = ctx.platform
  const [row] = await p.db
    .select({
      id: orders.id,
      number: orders.number,
      lang: orders.lang,
      channelId: orders.channelId,
      legalSnapshot: orders.legalSnapshot,
      billingAddress: orders.billingAddress,
      email: customers.email,
      channel: {
        code: channels.code,
        name: channels.statementName,
        timezone: channels.timezone,
        defaultLang: channels.defaultLang,
      },
      storageKey: orderAgreements.storageKey,
    })
    .from(orders)
    .innerJoin(channels, eq(channels.id, orders.channelId))
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .leftJoin(orderAgreements, eq(orderAgreements.orderId, orders.id))
    .where(eq(orders.publicId, orderPublicId))
    .limit(1)
  if (!row) return null
  const filename = `sales-agreement-${row.number.replace(/[^A-Za-z0-9._-]+/g, "-")}.html`
  const stored = async (key: string) => {
    const object = await p.storage.get(key)
    // Rendering again could produce another text; a lost file must be noticed instead.
    if (!object) throw new Error(`sales agreement file is missing: ${key}`)
    return { html: await new Response(object.body as BodyInit).text(), filename }
  }
  if (row.storageKey) return stored(row.storageKey)

  const langs = [row.lang, row.channel.defaultLang]
  const accepted = await Promise.all([
    acceptedText(p, row.legalSnapshot, langs, "pre-information"),
    acceptedText(p, row.legalSnapshot, langs, "distance-sales"),
  ])
  const texts = accepted.filter((text) => text !== null)
  if (texts.length === 0) return null
  const order = await getOrder(p, { orderPublicId, channelId: row.channelId })
  if (!order) return null
  const html = salesAgreementHtml({
    order,
    channelName: row.channel.name ?? row.channel.code,
    timezone: row.channel.timezone,
    store: await loadStoreBrand(p, row.channelId),
    shop: await loadShopValues(p, row.channelId, order.lang, ctx.now),
    buyer: {
      email: row.email,
      billingAddress: row.billingAddress as Record<string, unknown> | null,
    },
    texts,
  })
  const contentHash = await hashToken(html)
  const storageKey = `private/documents/${orderPublicId}/sales_agreement-${contentHash}.html`
  await p.storage.put(storageKey, html, { contentType: "text/html;charset=utf-8" })
  await p.atomic([
    p.db
      .insert(orderAgreements)
      .values({ orderId: row.id, contentHash, storageKey, createdAt: ctx.now })
      .onConflictDoNothing()
      .toSQL(),
  ])
  // two callers at once: both answer with the one that was kept
  const [kept] = await p.db
    .select({ storageKey: orderAgreements.storageKey })
    .from(orderAgreements)
    .where(eq(orderAgreements.orderId, row.id))
    .limit(1)
  return !kept || kept.storageKey === storageKey ? { html, filename } : stored(kept.storageKey)
}
