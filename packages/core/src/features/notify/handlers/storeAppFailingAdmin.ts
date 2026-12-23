// `storeApp.failing` admin fan-out: the owners learn that one of the shop's own small apps keeps failing.
import { storeApps } from "@openmers/db"
import { and, eq, isNotNull } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { adminLink, type SiteUrls } from "./links"
import { notifyOwners } from "./notifyOwners"

export const createStoreAppFailingAdminHandler =
  (urls: SiteUrls): JobHandler =>
  async (job, ctx) => {
    const { app: key, channel } = job.payload
    if (typeof key !== "string" || typeof channel !== "number") return
    const [app] = await ctx.platform.db
      .select({ name: storeApps.name, error: storeApps.lastError })
      .from(storeApps)
      // recovered or repaired meanwhile: nothing to tell
      .where(and(eq(storeApps.key, key), isNotNull(storeApps.lastError)))
      .limit(1)
    if (!app) return
    await notifyOwners(ctx, {
      sourcePublicId: job.publicId,
      type: "store_app_failing_admin",
      channelId: channel,
      build: async () => ({
        name: app.name,
        error: app.error ?? "",
        link: await adminLink(ctx.platform, urls, channel, "/admin/settings/apps"),
      }),
    })
  }
