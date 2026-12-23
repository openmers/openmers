import { listFieldDefinitions } from "../../fieldDefinitions/queries"
import { type ShownField, shownFields } from "../../fieldDefinitions/shownFields"
import type { RecordFieldEntity } from "../../fieldDefinitions/types"
import { resolveReferences } from "./references"
import type { CatalogIndexCtx } from "./shared"

/** The public fields of a page that is built when it is opened. */
export async function shopRecordFields(
  ctx: CatalogIndexCtx,
  entity: RecordFieldEntity,
  values: Record<string, unknown> | null,
  now?: number,
): Promise<ShownField[]> {
  if (!values || Object.keys(values).length === 0) return []
  const definitions = await listFieldDefinitions(ctx.platform.db, [entity])
  const fields = shownFields(definitions, values, ctx.lang, ctx.channel.defaultLang)
  return (await resolveReferences(ctx, [fields], now))[0] ?? []
}
