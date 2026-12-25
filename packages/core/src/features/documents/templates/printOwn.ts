import type { OrderView } from "../../orders"
import { buildOwnDocument } from "../buildDocument"
import { lineBins } from "../generate/lineBins"
import type { DocumentResult, DocumentStore } from "../types"
import { getDocumentTemplate } from "./store"
import { DocumentTemplateError, type TemplateCtx } from "./types"

/** Prints a document the shop added, for one order. */
export async function generateOwnDocument(
  ctx: TemplateCtx,
  id: string,
  input: { order: OrderView; channelName: string; store?: DocumentStore },
): Promise<DocumentResult> {
  const { name, html } = await getDocumentTemplate(ctx, id)
  if (name === null || html === null) {
    throw new DocumentTemplateError("NOT_FOUND", "no such document")
  }
  const bins = await lineBins(ctx.platform, input.order.publicId)
  const timezone = ctx.channel.timezone ?? undefined
  return buildOwnDocument({ name, html }, { ...input, timezone, bins })
}
