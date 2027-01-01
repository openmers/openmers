import type { Db } from "../../../platform"
import { METADATA_ENTITY_MAX_BYTES, validateMetadataWrite } from "../../extend"
import { checkedCustomFields } from "../../fieldDefinitions/checkFields"
import type { FieldEntity } from "../../fieldDefinitions/types"
import { CatalogError } from "./types"

type ExtensionFields = {
  customFields?: Record<string, unknown> | null
  metadata?: Record<string, unknown> | null
  privateMetadata?: Record<string, unknown> | null
}

const byteLength = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

/**
 * Metadata stays within the per-key and per-entity size limits; custom fields within the per-entity
 * limit. Runs before any write. Each field replaces the stored value, so it is checked on its own.
 */
function assertExtensionFields(input: ExtensionFields): void {
  if (input.customFields && byteLength(input.customFields) > METADATA_ENTITY_MAX_BYTES) {
    throw new CatalogError(
      "INVALID_INPUT",
      `customFields: larger than ${METADATA_ENTITY_MAX_BYTES} bytes.`,
    )
  }
  for (const field of ["metadata", "privateMetadata"] as const) {
    const value = input[field]
    if (!value) continue
    // Catalog writes come from staff or API keys, which carry no app id prefix.
    const result = validateMetadataWrite(null, {}, value)
    if (!result.ok) throw new CatalogError("INVALID_INPUT", `${field}: ${result.reason}`)
  }
}

/** The input with its custom fields checked against the shop's definitions, as they are stored. */
export async function withCheckedFields<T extends ExtensionFields>(
  db: Db,
  entity: FieldEntity,
  input: T,
  /** Public id of the record when it exists already. */
  self?: string,
): Promise<T> {
  assertExtensionFields(input)
  if (!input.customFields) return input
  const customFields = await checkedCustomFields(db, entity, input.customFields, self)
  return { ...input, customFields }
}
