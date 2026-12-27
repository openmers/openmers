import { renderTemplate, TemplateError } from "../../../lib/template"
import { buildOwnDocument } from "../buildDocument"
import { documentLang } from "../labels"
import { collectPicks } from "../pickList/collectPicks"
import type { PickListField } from "../pickList/fields"
import { pickListHtml } from "../pickList/pickListHtml"
import { isoDate } from "../render/helpers"
import type { DocumentStore } from "../types"
import { documentData } from "./data"
import { SAMPLE_BINS, sampleOrder } from "./sample"
import { DocumentTemplateError, type TemplateCtx } from "./types"

type Shop = { channelName: string; store?: DocumentStore }

const SAMPLE_SHOP: Shop = {
  channelName: "Sample shop",
  store: { address: "1 Sample Street", logoUrl: null },
}

const sampleInput = ({ channel, now, lang }: TemplateCtx, shop: Shop) => ({
  ...shop,
  order: sampleOrder(documentLang(lang), channel.defaultCurrency, now),
  timezone: channel.timezone ?? undefined,
  bins: SAMPLE_BINS,
})

export const sampleData = (ctx: TemplateCtx) => documentData(sampleInput(ctx, SAMPLE_SHOP))

/** The body, once it is known to print. */
export function checkHtml(ctx: TemplateCtx, html: string): string {
  try {
    renderTemplate(html, sampleData(ctx))
  } catch (error) {
    if (error instanceof TemplateError) {
      throw new DocumentTemplateError("INVALID_INPUT", error.message)
    }
    throw error
  }
  return html
}

export function checkFields(fields: PickListField[]): PickListField[] {
  const once = [...new Set(fields)]
  if (!once.includes("name") || !once.includes("quantity")) {
    throw new DocumentTemplateError("INVALID_INPUT", "a pick list needs the name and the quantity")
  }
  return once
}

/** A document printed from a sample order, before it is saved. */
export function previewDocument(
  ctx: TemplateCtx,
  shop: Shop,
  content: { html: string } | { fields: PickListField[] },
): string {
  const input = sampleInput(ctx, shop)
  if ("html" in content) {
    return buildOwnDocument({ name: "", html: checkHtml(ctx, content.html) }, input).html
  }
  return pickListHtml({
    picks: collectPicks([input.order], SAMPLE_BINS, new Map(), documentLang(ctx.lang)),
    fields: checkFields(content.fields),
    channelName: shop.channelName,
    lang: documentLang(ctx.lang),
    date: isoDate(ctx.now, ctx.channel.timezone ?? ""),
  })
}
