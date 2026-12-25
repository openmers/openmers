import { indexDomains, loadAdminActor, loadChannels, type Platform } from "@openmers/core"
import { adminUsers } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { CommerceConfigSource } from "../commerce/config"
import { type ApiContext, type ApiInitialContext, buildRequestCtx } from "./base"

/**
 * Trusted in-process context for background agent runs (cron/event). The creating admin's current
 * permissions are loaded fresh and injected as `internalAdmin`; no request header can set it.
 */
export async function backgroundAdminContext(
  platform: Platform,
  input: { adminUserId: number; channelId: number; now: number; commerce: CommerceConfigSource },
): Promise<ApiContext | null> {
  const [[row], channels] = await Promise.all([
    platform.db
      .select({ sessionVersion: adminUsers.sessionVersion })
      .from(adminUsers)
      .where(eq(adminUsers.id, input.adminUserId))
      .limit(1),
    loadChannels(platform),
  ])
  if (!row) return null
  const admin = await loadAdminActor(platform, {
    adminUserId: input.adminUserId,
    sessionVersion: row.sessionVersion,
    channelId: input.channelId,
  })
  if (!admin) return null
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
    commerce: input.commerce,
    cartSigner: {} as never,
    unsubscribeSigner: {} as never,
    confirmSigner: {} as never,
    giftCardCodes: {} as never,
    cacheParams: { products: [] },
    internalAdmin: admin,
  }
  const ctx = buildRequestCtx(initial)
  return { ...initial, ctx, ctxLoaded: true, admin }
}
