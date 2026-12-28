import { redirects } from "@openmers/db"
import { and, eq, inArray } from "drizzle-orm"
import { pathForms } from "./normalizePath"
import type { RedirectStatus, SeoAdminCtx } from "./types"

/**
 * One indexed lookup on `(channel_id, from_path)` for the storefront: `{ to, status }` or null.
 * `hits` is deliberately not updated here; the shop read path is read-only.
 */
export async function lookupRedirect(
  ctx: Pick<SeoAdminCtx, "platform" | "channel">,
  ...paths: string[]
): Promise<{ to: string; status: RedirectStatus } | null> {
  let forms: string[]
  try {
    forms = paths.flatMap(pathForms)
  } catch {
    return null
  }
  const row = (
    await ctx.platform.db
      .select({ to: redirects.toPath, status: redirects.status })
      .from(redirects)
      .where(and(eq(redirects.channelId, ctx.channel.id), inArray(redirects.fromPath, forms)))
      .limit(1)
  )[0]
  if (!row) return null
  // Rows written before paths were encoded may hold a raw target; a Location header must be ASCII.
  return { to: pathForms(row.to)[0] as string, status: row.status as RedirectStatus }
}
