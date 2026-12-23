import { contentEntries, contentTypes, fieldDefinitions } from "@openmers/db"
import { asc, eq, sql } from "drizzle-orm"
import type { Db } from "../../platform"
import { insertWithPublicId } from "../ids"
import { contentAudit, contentHandle, uniqueHandle } from "./helpers"
import { type ContentCtx, ContentError, type ContentType } from "./types"

export async function listContentTypes(db: Db): Promise<ContentType[]> {
  const rows = await db
    .select({
      id: contentTypes.publicId,
      handle: contentTypes.handle,
      name: contentTypes.name,
      entries: sql<number>`(SELECT count(*) FROM ${contentEntries}
        WHERE ${contentEntries.typeId} = ${contentTypes.id})`,
    })
    .from(contentTypes)
    .orderBy(asc(contentTypes.name), asc(contentTypes.id))
  return rows.map((row) => ({
    ...row,
    id: row.id as ContentType["id"],
    entries: Number(row.entries),
  }))
}

export async function getContentType(db: Db, id: string): Promise<ContentType> {
  const found = (await listContentTypes(db)).find((type) => type.id === id)
  if (!found) throw new ContentError("CONTENT_NOT_FOUND", "content type not found")
  return found
}

export async function createContentType(
  ctx: ContentCtx,
  input: { name: string; handle?: string },
): Promise<ContentType> {
  const name = input.name.trim()
  const values = { name, handle: contentHandle(input.handle || name) }
  const id = await uniqueHandle(() =>
    insertWithPublicId(
      ctx.platform,
      (publicId) => [
        contentAudit(ctx, "type_create", "content_type", publicId, values),
        ctx.platform.db
          .insert(contentTypes)
          .values({ ...values, publicId, createdAt: ctx.now, updatedAt: ctx.now })
          .toSQL(),
      ],
      { prefix: "cty_" },
    ),
  )
  return getContentType(ctx.platform.db, id)
}

export async function renameContentType(
  ctx: ContentCtx,
  id: string,
  name: string,
): Promise<ContentType> {
  await getContentType(ctx.platform.db, id)
  await ctx.platform.atomic([
    contentAudit(ctx, "type_update", "content_type", id, { name }),
    ctx.platform.db
      .update(contentTypes)
      .set({ name: name.trim(), updatedAt: ctx.now })
      .where(eq(contentTypes.publicId, id))
      .toSQL(),
  ])
  return getContentType(ctx.platform.db, id)
}

/** Only an empty type nothing points at can go; its own fields go with it. */
export async function deleteContentType(ctx: ContentCtx, id: string): Promise<void> {
  const { db } = ctx.platform
  const type = await getContentType(db, id)
  if (type.entries > 0) throw new ContentError("CONTENT_IN_USE", "delete its entries first")
  const [user] = await db
    .select({ name: fieldDefinitions.name })
    .from(fieldDefinitions)
    .where(sql`json_extract(${fieldDefinitions.rules}, '$.to') = ${id}`)
    .limit(1)
  if (user) {
    throw new ContentError("CONTENT_IN_USE", `the custom field "${user.name}" points at it`)
  }
  await ctx.platform.atomic([
    contentAudit(ctx, "type_delete", "content_type", id),
    db.delete(fieldDefinitions).where(eq(fieldDefinitions.entity, id)).toSQL(),
    // an entry added meanwhile is refused by the foreign key, so the whole write fails
    db.delete(contentTypes).where(eq(contentTypes.publicId, id)).toSQL(),
  ])
}
