import { type Measure, PRIVATE_TARGETS } from "@openmers/contract/fieldKinds"
import { fieldDefinitions } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import type { AtomicStatement } from "../../platform"
import { auditStatement } from "../audit"
import { purgeContent } from "../cache"
import { insertWithPublicId } from "../ids"
import { fullReindexJob } from "../outbox"
import { auditActorOf } from "./auditActor"
import { fieldView, listFieldDefinitions } from "./queries"
import { assertTypes, checkedRules, cleanLabels, fieldKeyOf, hasPage } from "./rules"
import {
  type FieldDefinition,
  type FieldDefinitionInput,
  type FieldDefinitionPatch,
  type FieldEntity,
  FieldError,
  type FieldsCtx,
  type FieldType,
  SHOP_ENTITIES,
  TRANSLATED_TYPES,
} from "./types"
import { assertNoCollectionUses, checkedUses } from "./uses"

export const MAX_FIELDS_PER_ENTITY = 100
const ONE_ONLY: ReadonlySet<FieldType> = new Set(["id", "json"])

function audit(
  ctx: FieldsCtx,
  action: string,
  id: string,
  before?: unknown,
  after?: unknown,
): AtomicStatement {
  const { actor, now, requestId } = ctx
  return auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(actor),
      action: `fields:${action}`,
      entityType: "field_definition",
      entityPublicId: id,
      before,
      after,
      requestId,
    },
    now,
  )
}

/** A field that points at a customer, an order or a company is for the team, whatever was asked. */
const isShown = (entity: string, { to = "" }: { to?: string }, wanted: boolean) =>
  wanted && hasPage(entity) && !PRIVATE_TARGETS.has(to)

/** Product pages are built ahead, so a change of what they show rebuilds them. */
const rebuild = (ctx: FieldsCtx, entity: string, shown: boolean) =>
  shown && SHOP_ENTITIES[entity as keyof typeof SHOP_ENTITIES] === null
    ? [fullReindexJob(ctx.platform, 0, ctx.now)]
    : []

/** The other pages are built when opened; the kept copies go. */
async function purge(ctx: FieldsCtx, entity: string, shown: boolean): Promise<void> {
  // an entry can be shown on any page, so all of them go
  const tag = entity.startsWith("cty_") ? [] : SHOP_ENTITIES[entity as keyof typeof SHOP_ENTITIES]
  if (shown && tag) await purgeContent(ctx.platform.purge, typeof tag === "string" ? [tag] : tag)
}

async function find(ctx: FieldsCtx, id: string) {
  const [row] = await ctx.platform.db
    .select()
    .from(fieldDefinitions)
    .where(eq(fieldDefinitions.publicId, id))
    .limit(1)
  if (!row) throw new FieldError("FIELD_NOT_FOUND", "custom field not found")
  return row
}

export async function createFieldDefinition(
  ctx: FieldsCtx,
  input: FieldDefinitionInput,
): Promise<FieldDefinition> {
  const { entity, type, list = false, translated = false } = input
  const name = input.name.trim()
  if (translated && (!TRANSLATED_TYPES.has(type) || input.rules?.choices?.length)) {
    throw new FieldError("FIELD_INVALID", "only a free text can differ per language")
  }
  if (list && ONE_ONLY.has(type)) throw new FieldError("FIELD_INVALID", "this type takes one value")
  const rules = {
    ...checkedRules(type, input.rules, list),
    ...checkedUses({ entity, type, list, rules: input.rules ?? {} }),
  }
  await assertTypes(ctx, [entity, ...(rules.to ? [rules.to] : [])])
  const existing = await listFieldDefinitions(ctx.platform.db, [entity])
  if (existing.length >= MAX_FIELDS_PER_ENTITY) {
    throw new FieldError("FIELD_INVALID", `at most ${MAX_FIELDS_PER_ENTITY} custom fields`)
  }
  const key = input.key ?? fieldKeyOf(name)
  // an order keeps the buyer's own answers and what apps tell the buyer under these keys
  if (
    !/^[a-z][a-z0-9_]{0,39}$/.test(key) ||
    (entity === "order" && ["checkout", "info"].includes(key))
  ) {
    throw new FieldError("FIELD_INVALID", `"${key}" cannot be a key`)
  }
  if (existing.some((field) => field.key === key)) {
    throw new FieldError("FIELD_CONFLICT", `a custom field with the key "${key}" exists`)
  }
  const values = {
    entity,
    key,
    name,
    description: input.description?.trim() || null,
    type,
    list,
    translated,
    rules,
    public: isShown(entity, rules, input.public ?? false),
    labels: cleanLabels(input.labels),
  }
  const id = await insertWithPublicId(
    ctx.platform,
    (publicId) => [
      audit(ctx, "create", publicId, undefined, values),
      ctx.platform.db
        .insert(fieldDefinitions)
        .values({
          ...values,
          publicId,
          position: sql`(SELECT coalesce(max(position), -1) + 1 FROM field_definitions WHERE entity = ${entity})`,
          createdAt: ctx.now,
          updatedAt: ctx.now,
        })
        .toSQL(),
      ...rebuild(ctx, entity, values.public),
    ],
    { prefix: "fld_" },
  )
  await purge(ctx, entity, values.public)
  return fieldView(await find(ctx, id))
}

export async function updateFieldDefinition(
  ctx: FieldsCtx,
  id: string,
  patch: FieldDefinitionPatch,
): Promise<FieldDefinition> {
  const current = await find(ctx, id)
  const type = current.type as FieldType
  const next = {
    name: patch.name?.trim() ?? current.name,
    description:
      patch.description === undefined ? current.description : patch.description?.trim() || null,
    rules: patch.rules
      ? {
          ...checkedRules(
            type,
            // what it points at, or measures, is part of its type
            { ...patch.rules, to: current.rules.to, measure: current.rules.measure as Measure },
            current.list,
          ),
          ...checkedUses({
            entity: current.entity as FieldEntity,
            type,
            list: current.list,
            rules: { ...patch.rules, to: current.rules.to },
          }),
        }
      : current.rules,
    public: isShown(current.entity, current.rules, patch.public ?? current.public),
    labels: patch.labels ? cleanLabels(patch.labels) : current.labels,
  }
  if (current.translated && next.rules.choices) {
    throw new FieldError("FIELD_INVALID", "a text that differs per language has no choices")
  }
  if (!next.rules.condition) await assertNoCollectionUses(ctx.platform.db, current)
  const { name, description, rules, labels } = current
  await ctx.platform.atomic([
    audit(ctx, "update", id, { name, description, rules, public: current.public, labels }, next),
    ctx.platform.db
      .update(fieldDefinitions)
      .set({ ...next, updatedAt: ctx.now })
      .where(eq(fieldDefinitions.id, current.id))
      .toSQL(),
    ...rebuild(ctx, current.entity, current.public || next.public),
  ])
  await purge(ctx, current.entity, current.public || next.public)
  return fieldView(await find(ctx, id))
}

/** The stored values stay on the records, unnamed; a new field with the same key shows them again. */
export async function deleteFieldDefinition(ctx: FieldsCtx, id: string): Promise<void> {
  const current = await find(ctx, id)
  await assertNoCollectionUses(ctx.platform.db, current)
  await ctx.platform.atomic([
    audit(ctx, "delete", id, fieldView(current)),
    ctx.platform.db.delete(fieldDefinitions).where(eq(fieldDefinitions.id, current.id)).toSQL(),
    ...rebuild(ctx, current.entity, current.public),
  ])
  await purge(ctx, current.entity, current.public)
}

/** Puts the fields of one kind of record in the given order; ids left out keep theirs, after these. */
export async function orderFieldDefinitions(
  ctx: FieldsCtx,
  entity: FieldEntity,
  ids: readonly string[],
): Promise<FieldDefinition[]> {
  const current = await listFieldDefinitions(ctx.platform.db, [entity])
  const known = new Set(current.map((field) => field.id))
  if (ids.some((id) => !known.has(id))) {
    throw new FieldError("FIELD_NOT_FOUND", "custom field not found")
  }
  const order = [...new Set([...ids, ...known])]
  const shown = current.some((field) => field.public)
  await ctx.platform.atomic([
    audit(ctx, "order", entity, { ids: [...known] }, { ids: order }),
    ...order.map((id, position) =>
      ctx.platform.db
        .update(fieldDefinitions)
        .set({ position, updatedAt: ctx.now })
        .where(and(eq(fieldDefinitions.publicId, id), eq(fieldDefinitions.entity, entity)))
        .toSQL(),
    ),
    ...rebuild(ctx, entity, shown),
  ])
  await purge(ctx, entity, shown)
  return listFieldDefinitions(ctx.platform.db, [entity])
}
