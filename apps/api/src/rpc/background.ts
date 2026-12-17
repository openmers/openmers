import {
  type AdminActor,
  indexDomains,
  loadAdminActor,
  loadChannels,
  type Platform,
} from "@openmers/core"
import { sql } from "drizzle-orm"
import { type ApiContext, type ApiInitialContext, buildRequestCtx } from "./base"

/**
 * Trusted in-process context for background agent runs (cron/event). The creating admin's current
 * permissions are loaded fresh and injected as `internalAdmin`; no request header can set it.
 */
export async function backgroundAdminContext(
  platform: Platform,
  input: { adminUserId: number; channelId: number; now: number },
): Promise<ApiContext | null> {
  const [rows = []] = await platform.batch([
    platform.db
      .select({ sessionVersion: sql<number>`"session_version"` })
      .from(sql`"admin_users"`)
      .where(sql`"id" = ${input.adminUserId}`)
      .toSQL() as never,
  ])
  const version = rows[0]
    ? Number((rows[0] as { sessionVersion?: number }).sessionVersion ?? 0)
    : null
  if (version === null) return null
  const admin = await loadAdminActor(platform, {
    adminUserId: input.adminUserId,
    sessionVersion: version,
    channelId: input.channelId,
  })
  if (!admin) return null
  const channels = await loadChannels(platform)
  const channel = channels.find((entry) => entry.id === input.channelId)
  if (!channel) return null
  const initial: ApiInitialContext = {
    platform,
    snapshot: { channels, byDomain: indexDomains(channels), version: 0 },
    invalidateChannels: () => {},
    api: "admin",
    host: null,
    channelHeader: channel.publicId,
    now: input.now,
    requestId: `agent-run-${input.now}`,
    adminAuth: {} as never,
    customerAuth: {} as never,
    reqHeaders: new Headers(),
    https: false,
    commerce: {} as never,
    cartSigner: {} as never,
    unsubscribeSigner: {} as never,
    cacheParams: { products: [] },
    internalAdmin: admin,
  }
  const ctx = buildRequestCtx(initial)
  return { ...initial, ctx, ctxLoaded: true, admin }
}
