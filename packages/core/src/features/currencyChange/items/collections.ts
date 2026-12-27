import { collections, collectionTranslations } from "@openmers/db"
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm"
import { collectionAmounts } from "../amounts"
import { convertWith, type Found, type ItemsInput } from "../collect"

/** Rules with a price condition look at the main channel's prices. */
export async function collectionItems({ db, channel, change, now }: ItemsInput): Promise<Found[]> {
  if (!channel.isDefault) return []
  const rows = await db
    .select({
      id: collections.id,
      publicId: collections.publicId,
      filters: collections.filters,
      name: collectionTranslations.name,
    })
    .from(collections)
    .leftJoin(
      collectionTranslations,
      and(
        eq(collectionTranslations.collectionId, collections.id),
        eq(collectionTranslations.lang, channel.defaultLang),
      ),
    )
    .where(and(isNull(collections.deletedAt), isNotNull(collections.filters)))
  return rows.flatMap((row) => {
    const { value, before, after, any } = convertWith(change, (next) =>
      collectionAmounts(row.filters ?? [], next),
    )
    if (!any) return []
    return {
      item: {
        kind: "collection" as const,
        id: row.publicId,
        name: row.name ?? "",
        before,
        after,
        typed: false,
        shared: false,
      },
      write: (guard) =>
        db
          .update(collections)
          .set({ filters: value, version: sql`${collections.version} + 1`, updatedAt: now })
          .where(and(eq(collections.id, row.id), guard))
          .toSQL(),
    } satisfies Found
  })
}
