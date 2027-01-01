import { contentEntries, contentTypes } from "@openmers/db"
import { and, eq, or, type SQL, sql } from "drizzle-orm"
import { escapeLike } from "../../lib/like"
import { affected, type Db } from "../../platform"
import { purgeContent } from "../cache"
import { checkedCustomFields } from "../fieldDefinitions"
import { insertWithPublicId } from "../ids"
import { getContentType } from "./contentTypes"
import { contentAudit, contentHandle, uniqueHandle } from "./helpers"
import {
  type ContentCtx,
  type ContentEntry,
  ContentError,
  type EntryInput,
  type EntryStatus,
} from "./types"

const COLUMNS = {
  rowId: contentEntries.id,
  id: contentEntries.publicId,
  typeId: contentTypes.publicId,
  handle: contentEntries.handle,
  name: contentEntries.name,
  status: contentEntries.status,
  customFields: contentEntries.customFields,
  version: contentEntries.version,
  updatedAt: contentEntries.updatedAt,
}

const select = (db: Db) =>
  db
    .select(COLUMNS)
    .from(contentEntries)
    .innerJoin(contentTypes, eq(contentTypes.id, contentEntries.typeId))

type Row = Awaited<ReturnType<typeof select>>[number]
const view = ({ rowId: _, ...row }: Row): ContentEntry => ({
  ...row,
  status: row.status as EntryStatus,
  customFields: row.customFields ?? {},
})

/** Entries of one type, newest first; `q` matches the name or the handle. */
export async function listContentEntries(
  db: Db,
  input: { typeId: string; q?: string; cursor?: string; limit: number },
): Promise<{ items: ContentEntry[]; nextCursor: string | null }> {
  const filters: (SQL | undefined)[] = [eq(contentTypes.publicId, input.typeId)]
  if (input.q) {
    const pattern = `%${escapeLike(input.q)}%`
    filters.push(
      or(
        sql`${contentEntries.name} LIKE ${pattern} ESCAPE '\\'`,
        sql`${contentEntries.handle} LIKE ${pattern} ESCAPE '\\'`,
      ),
    )
  }
  // the cursor is the last entry seen; one that is gone meanwhile ends the list
  if (input.cursor) {
    filters.push(
      sql`${contentEntries.id} < (SELECT e.id FROM content_entries e WHERE e.public_id = ${input.cursor})`,
    )
  }
  const rows = await select(db)
    .where(and(...filters))
    .orderBy(sql`${contentEntries.id} DESC`)
    .limit(input.limit + 1)
  const items = rows.slice(0, input.limit).map(view)
  return { items, nextCursor: rows.length > input.limit ? (items.at(-1)?.id ?? null) : null }
}

export async function getContentEntry(db: Db, id: string): Promise<ContentEntry> {
  const [row] = await select(db).where(eq(contentEntries.publicId, id)).limit(1)
  if (!row) throw new ContentError("CONTENT_NOT_FOUND", "entry not found")
  return view(row)
}

export async function createContentEntry(
  ctx: ContentCtx,
  input: EntryInput & { typeId: string },
): Promise<ContentEntry> {
  const { db } = ctx.platform
  const type = await getContentType(db, input.typeId)
  const name = input.name.trim()
  const values = {
    name,
    handle: contentHandle(input.handle || name),
    status: input.status ?? "draft",
    customFields: await checkedCustomFields(db, type.id, input.customFields ?? {}),
  }
  const id = await uniqueHandle(() =>
    insertWithPublicId(
      ctx.platform,
      (publicId) => [
        contentAudit(ctx, "entry_create", "content_entry", publicId, { ...values, type: type.id }),
        db
          .insert(contentEntries)
          .values({
            ...values,
            publicId,
            typeId: sql`(SELECT id FROM content_types WHERE public_id = ${type.id})`,
            createdAt: ctx.now,
            updatedAt: ctx.now,
          })
          .toSQL(),
      ],
      { prefix: "cen_" },
    ),
  )
  return getContentEntry(db, id)
}

export async function updateContentEntry(
  ctx: ContentCtx,
  input: { id: string; version: number; patch: Partial<EntryInput> },
): Promise<ContentEntry> {
  const { db } = ctx.platform
  const { id, version, patch } = input
  const current = await getContentEntry(db, id)
  const next = {
    name: patch.name?.trim() ?? current.name,
    handle: patch.handle ? contentHandle(patch.handle) : current.handle,
    status: patch.status ?? current.status,
    customFields: patch.customFields
      ? await checkedCustomFields(db, current.typeId as `cty_${string}`, patch.customFields, id)
      : current.customFields,
  }
  if (current.version !== version) throw new ContentError("CONTENT_CONFLICT", "entry was changed")
  const result = await uniqueHandle(() =>
    ctx.platform.atomic([
      db
        .update(contentEntries)
        .set({ ...next, version: version + 1, updatedAt: ctx.now })
        .where(and(eq(contentEntries.publicId, id), eq(contentEntries.version, version)))
        .toSQL(),
      contentAudit(ctx, "entry_update", "content_entry", id, { fields: Object.keys(patch) }),
    ]),
  )
  if (!affected(result, 0)) throw new ContentError("CONTENT_CONFLICT", "entry was changed")
  await purgeShown(ctx, current.status, next.status)
  return getContentEntry(db, id)
}

/** What still points at the entry simply stops showing it. */
export async function deleteContentEntry(ctx: ContentCtx, id: string): Promise<void> {
  const current = await getContentEntry(ctx.platform.db, id)
  await ctx.platform.atomic([
    contentAudit(ctx, "entry_delete", "content_entry", id, { name: current.name }),
    ctx.platform.db.delete(contentEntries).where(eq(contentEntries.publicId, id)).toSQL(),
  ])
  await purgeShown(ctx, current.status)
}

/** An active entry can be shown on any page, so the kept copies of all of them go. */
async function purgeShown(ctx: ContentCtx, ...statuses: EntryStatus[]): Promise<void> {
  if (statuses.includes("active")) await purgeContent(ctx.platform.purge, [])
}
