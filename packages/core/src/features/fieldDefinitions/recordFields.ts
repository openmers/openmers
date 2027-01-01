import { sql } from "drizzle-orm"
import { affected, type Db, sqlStatement } from "../../platform"
import { auditStatement } from "../audit"
import { purgeContent } from "../cache"
import { auditActorOf } from "./auditActor"
import { parseFieldValue } from "./parseValue"
import { listFieldDefinitions } from "./queries"
import { assertReferences } from "./references"
import { FieldError, type FieldsCtx, type RecordFieldEntity, SHOP_ENTITIES } from "./types"
import { assertUnique } from "./unique"

type Values = Record<string, unknown>

const TABLES: Record<RecordFieldEntity, string> = {
  collection: "collections",
  customer: "customers",
  order: "orders",
  company: "companies",
  page: "pages",
  post: "posts",
}

/** The filled-in custom fields of one record; what an integration stored beside them is left out. */
export async function getRecordFields(
  db: Db,
  entity: RecordFieldEntity,
  id: string,
): Promise<Values> {
  const [definitions, rows] = await Promise.all([
    listFieldDefinitions(db, [entity]),
    db.all<{ fields: string | null }>(
      sql`SELECT custom_fields AS fields FROM ${sql.identifier(TABLES[entity])} WHERE public_id = ${id}`,
    ),
  ])
  if (!rows[0]) throw new FieldError("FIELD_NOT_FOUND", "record not found")
  const stored = JSON.parse(rows[0].fields ?? "{}") as Values
  return Object.fromEntries(
    definitions.flatMap(({ key }) => (stored[key] === undefined ? [] : [[key, stored[key]]])),
  )
}

/** Writes the given fields of one record and leaves the rest; `null` empties one. */
export async function setRecordFields(
  ctx: FieldsCtx,
  entity: RecordFieldEntity,
  id: string,
  values: Values,
): Promise<Values> {
  const { platform, now, requestId } = ctx
  const definitions = new Map(
    (await listFieldDefinitions(platform.db, [entity])).map((field) => [field.key, field]),
  )
  const filled: Values = {}
  let next = sql`coalesce(custom_fields, '{}')`
  for (const [key, raw] of Object.entries(values)) {
    const definition = definitions.get(key)
    if (!definition) throw new FieldError("FIELD_INVALID", `there is no custom field "${key}"`)
    const parsed = parseFieldValue(definition, raw)
    if (!parsed.ok) throw new FieldError("FIELD_INVALID", `${definition.name} ${parsed.reason}`)
    // a defined key holds only letters, digits and _, so it is safe inside the path
    next = sql`json_remove(${next}, ${sql.raw(`'$.${key}'`)})`
    if (parsed.value !== null) filled[key] = parsed.value
  }
  await assertReferences(platform.db, definitions.values(), filled)
  await assertUnique(platform.db, entity, definitions.values(), filled, id)
  // removed first, so the patch replaces a value instead of merging into it
  const result = await platform.atomic([
    sqlStatement(sql`UPDATE ${sql.identifier(TABLES[entity])}
      SET custom_fields = json_patch(${next}, ${JSON.stringify(filled)}), updated_at = ${now}
      WHERE public_id = ${id}`),
    auditStatement(
      platform.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "fields:set",
        entityType: entity,
        entityPublicId: id,
        after: { fields: Object.keys(values) },
        requestId,
      },
      now,
    ),
  ])
  if (!affected(result, 0)) throw new FieldError("FIELD_NOT_FOUND", "record not found")
  const tag = SHOP_ENTITIES[entity]
  if (tag) await purgeContent(platform.purge, [tag])
  return getRecordFields(platform.db, entity, id)
}
