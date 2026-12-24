import { pages, pageTranslations } from "@openmers/db"
import { and, eq, inArray } from "drizzle-orm"
import type { Platform } from "../../../platform"

type Accepted = { pageId?: unknown; version?: unknown }

/**
 * The page of this legal role the order was placed under, in the order's language. `null` when the shop
 * had none, and also when the page changed since: today's text is not what the buyer accepted.
 */
export async function acceptedText(
  p: Pick<Platform, "db">,
  legalSnapshot: unknown,
  langs: readonly string[],
  role: "distance-sales" | "pre-information",
): Promise<string | null> {
  const accepted = (legalSnapshot as { legalPages?: Record<string, Accepted> } | null)
    ?.legalPages?.[role]
  if (typeof accepted?.pageId !== "string" || typeof accepted.version !== "number") return null
  const rows = await p.db
    .select({ lang: pageTranslations.lang, body: pageTranslations.bodyMd })
    .from(pages)
    .innerJoin(pageTranslations, eq(pageTranslations.pageId, pages.id))
    .where(
      and(
        eq(pages.publicId, accepted.pageId),
        eq(pages.version, accepted.version),
        inArray(pageTranslations.lang, [...langs]),
      ),
    )
  const body = langs.map((lang) => rows.find((row) => row.lang === lang)?.body.trim())
  return body.find(Boolean) ?? null
}
