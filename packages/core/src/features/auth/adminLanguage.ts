import { adminUsers } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { Platform } from "../../platform"

/** The panel language an admin chose, by id or address; `null` when they never did. */
export async function getAdminLanguage(
  db: Platform["db"],
  admin: { id: number } | { email: string },
): Promise<string | null> {
  const [row] = await db
    .select({ lang: adminUsers.lang })
    .from(adminUsers)
    .where("id" in admin ? eq(adminUsers.id, admin.id) : eq(adminUsers.email, admin.email))
    .limit(1)
  return row?.lang ?? null
}

/** A personal preference, so nothing goes into the audit log. */
export async function setAdminLanguage(
  db: Platform["db"],
  admin: { id: number },
  lang: string,
  now: number,
): Promise<void> {
  await db
    .update(adminUsers)
    .set({ lang, updatedAt: new Date(now) })
    .where(eq(adminUsers.id, admin.id))
}
