import type { Db } from "../../platform"
import { parseFieldValue } from "./parseValue"
import { listFieldDefinitions } from "./queries"
import { assertReferences } from "./references"
import { type FieldEntity, FieldError } from "./types"
import { assertUnique } from "./unique"

type Values = Record<string, unknown>

/**
 * The custom fields of one write, checked against the shop's definitions. A key without a definition
 * is an integration's own data and passes as it is. Nothing is read when no field is given.
 */
export async function checkedCustomFields<T extends Values | null | undefined>(
  db: Db,
  entity: FieldEntity,
  values: T,
  /** Public id of the record when it exists already. */
  self?: string,
): Promise<T> {
  if (!values || Object.keys(values).length === 0) return values
  const definitions = new Map(
    (await listFieldDefinitions(db, [entity])).map((definition) => [definition.key, definition]),
  )
  const out: Values = {}
  for (const [key, raw] of Object.entries(values)) {
    const definition = definitions.get(key)
    if (!definition) {
      out[key] = raw
      continue
    }
    const parsed = parseFieldValue(definition, raw)
    if (!parsed.ok) throw new FieldError("FIELD_INVALID", `${definition.name} ${parsed.reason}`)
    if (parsed.value !== null) out[key] = parsed.value
  }
  await assertReferences(db, definitions.values(), out)
  await assertUnique(db, entity, definitions.values(), out, self)
  return out as T
}
