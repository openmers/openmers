import { documentTemplates } from "@openmers/db"
import { and, asc, eq, sql } from "drizzle-orm"
import { variableNames } from "../../../lib/templateVariables"
import { type AuditActor, auditStatement } from "../../audit"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../../ids"
import { type PickListField, readPickListFields } from "../pickList/fields"
import type { DocumentKind } from "../types"
import { BUILT_IN_SOURCES } from "./builtIn"
import { checkFields, checkHtml, sampleData } from "./check"
import {
  BUILT_IN_TEMPLATES,
  type BuiltInTemplate,
  DocumentTemplateError,
  type DocumentTemplateSummary,
  type DocumentTemplateView,
  type TemplateContent,
  type TemplateCtx,
} from "./types"

type Row = typeof documentTemplates.$inferSelect

/** The condition of the index that keeps one row per built-in document. */
const builtInRow = sql`"kind" <> 'custom'`

const isBuiltIn = (id: string): id is BuiltInTemplate =>
  (BUILT_IN_TEMPLATES as readonly string[]).includes(id)

const rowsOf = ({ platform, channel }: Pick<TemplateCtx, "platform" | "channel">) =>
  platform.db
    .select()
    .from(documentTemplates)
    .where(eq(documentTemplates.channelId, channel.id))
    .orderBy(asc(documentTemplates.id))

async function find(
  { platform, channel }: Pick<TemplateCtx, "platform" | "channel">,
  id: string,
): Promise<Row | undefined> {
  const [row] = await platform.db
    .select()
    .from(documentTemplates)
    .where(
      and(
        eq(documentTemplates.channelId, channel.id),
        isBuiltIn(id) ? eq(documentTemplates.kind, id) : eq(documentTemplates.publicId, id),
      ),
    )
  if (!row && !isBuiltIn(id)) throw new DocumentTemplateError("NOT_FOUND", "no such document")
  return row
}

const summary = (kind: Row["kind"], row: Row | undefined): DocumentTemplateSummary => ({
  id: kind === "custom" && row ? row.publicId : kind,
  kind,
  name: row?.name ?? null,
  customized: row !== undefined,
  updatedAt: row?.updatedAt ?? null,
})

/** The built-in documents, then the ones the shop added. */
export async function listDocumentTemplates(ctx: TemplateCtx): Promise<DocumentTemplateSummary[]> {
  const rows = await rowsOf(ctx)
  return [
    ...BUILT_IN_TEMPLATES.map((kind) =>
      summary(
        kind,
        rows.find((row) => row.kind === kind),
      ),
    ),
    ...rows.filter((row) => row.kind === "custom").map((row) => summary("custom", row)),
  ]
}

export async function getDocumentTemplate(
  ctx: TemplateCtx,
  id: string,
): Promise<DocumentTemplateView> {
  const row = await find(ctx, id)
  const kind = isBuiltIn(id) ? id : "custom"
  if (kind === "pick_list") {
    const fields = readPickListFields(row?.fields)
    return { ...summary(kind, row), html: null, fields, variables: [] }
  }
  const html = row?.html ?? (kind === "custom" ? "" : BUILT_IN_SOURCES[kind])
  return { ...summary(kind, row), html, fields: null, variables: variableNames(sampleData(ctx)) }
}

/** The shop's own version of a printed kind; `undefined` prints the built-in one. */
export async function loadTemplateSource(
  ctx: Pick<TemplateCtx, "platform" | "channel">,
  kind: DocumentKind,
): Promise<string | undefined> {
  return (await find(ctx, kind))?.html ?? undefined
}

export async function loadPickListFields(ctx: TemplateCtx): Promise<PickListField[]> {
  return readPickListFields((await find(ctx, "pick_list"))?.fields)
}

function audit(ctx: TemplateCtx, id: string, action: string) {
  const { actor, channel, now, requestId, platform } = ctx
  const by: AuditActor =
    actor.type === "admin" || actor.type === "app" || actor.type === "apiKey"
      ? { type: actor.type, id: actor.id }
      : { type: "system" }
  return auditStatement(
    platform.db,
    {
      actor: by,
      action: `documentTemplates:${action}`,
      entityType: "document_template",
      entityPublicId: id,
      channelId: channel.id,
      after: { id },
      requestId,
    },
    now,
  )
}

const stamp = (now: number) => ({ createdAt: now, updatedAt: now })

/** A document of the shop's own, printed from an order next to the built-in ones. */
export async function createDocumentTemplate(
  ctx: TemplateCtx,
  input: { name: string; html: string },
): Promise<DocumentTemplateView> {
  const { platform: p, channel, now } = ctx
  const publicId = newPublicId(PUBLIC_ID_PREFIXES.document_templates)
  const values = { publicId, channelId: channel.id, kind: "custom" as const, ...stamp(now) }
  await p.atomic([
    p.db
      .insert(documentTemplates)
      .values({ ...values, name: input.name.trim(), html: checkHtml(ctx, input.html) })
      .toSQL(),
    audit(ctx, publicId, "create"),
  ])
  return getDocumentTemplate(ctx, publicId)
}

/** Changes a document; the first change of a built-in one makes the shop's own version of it. */
export async function saveDocumentTemplate(
  ctx: TemplateCtx,
  id: string,
  { name, html, fields }: TemplateContent,
): Promise<DocumentTemplateView> {
  const row = await find(ctx, id)
  const { platform: p, channel, now } = ctx
  const listed = id === "pick_list"
  if (listed ? html !== undefined : fields !== undefined) {
    throw new DocumentTemplateError(
      "INVALID_INPUT",
      listed ? "the pick list takes fields, not html" : "only the pick list takes fields",
    )
  }
  if (isBuiltIn(id) && name !== undefined) {
    throw new DocumentTemplateError("INVALID_INPUT", "a built-in document keeps its name")
  }
  const content = {
    ...(name === undefined ? {} : { name: name.trim() }),
    ...(html === undefined ? {} : { html: checkHtml(ctx, html) }),
    ...(fields === undefined ? {} : { fields: checkFields(fields) }),
  }
  if (Object.keys(content).length === 0) return getDocumentTemplate(ctx, id)
  await p.atomic([
    isBuiltIn(id)
      ? p.db
          .insert(documentTemplates)
          .values({
            publicId: newPublicId(PUBLIC_ID_PREFIXES.document_templates),
            channelId: channel.id,
            kind: id,
            ...content,
            ...stamp(now),
          })
          .onConflictDoUpdate({
            target: [documentTemplates.channelId, documentTemplates.kind],
            targetWhere: builtInRow,
            set: { ...content, updatedAt: now },
          })
          .toSQL()
      : p.db
          .update(documentTemplates)
          .set({ ...content, updatedAt: now })
          .where(eq(documentTemplates.id, row?.id ?? 0))
          .toSQL(),
    audit(ctx, id, "update"),
  ])
  return getDocumentTemplate(ctx, id)
}

/** Takes a built-in document back to its first form, or deletes one the shop added. */
export async function deleteDocumentTemplate(ctx: TemplateCtx, id: string): Promise<void> {
  const row = await find(ctx, id)
  if (!row) return
  const { platform: p } = ctx
  await p.atomic([
    p.db.delete(documentTemplates).where(eq(documentTemplates.id, row.id)).toSQL(),
    audit(ctx, id, isBuiltIn(id) ? "reset" : "delete"),
  ])
}
