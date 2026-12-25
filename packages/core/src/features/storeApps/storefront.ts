import { storeApps, storeAppVersions } from "@openmers/db"
import { and, asc, eq, sql } from "drizzle-orm"
import type { Platform } from "../../platform"
import type { StoreAppManifest } from "./manifest"
import { placesOf, type StorefrontApp } from "./storefrontManifest"

/** Live apps that show something in the shop, oldest first. */
export async function listStorefrontApps(p: Pick<Platform, "db">): Promise<StorefrontApp[]> {
  const rows = await p.db
    .select({ key: storeApps.key, manifest: storeAppVersions.manifest })
    .from(storeApps)
    .innerJoin(
      storeAppVersions,
      and(
        eq(storeAppVersions.appId, storeApps.id),
        eq(storeAppVersions.number, storeApps.currentVersion),
      ),
    )
    .where(
      and(
        eq(storeApps.enabled, true),
        sql`json_extract(${storeAppVersions.manifest}, '$.storefront') IS NOT NULL`,
      ),
    )
    .orderBy(asc(storeApps.id))
  return rows.map(({ key, manifest }) => {
    const { storefront } = manifest as StoreAppManifest
    return {
      key,
      pages: (storefront?.pages ?? []).map(({ path, title }) => ({ path, title })),
      places: placesOf(manifest as StoreAppManifest),
      product: storefront?.product !== undefined,
    }
  })
}
