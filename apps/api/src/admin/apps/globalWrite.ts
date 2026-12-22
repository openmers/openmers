import { RpcError } from "@openmers/contract"
import { canGrant, isPermission } from "@openmers/core"
import type { ApiContext } from "../../rpc/base"

/**
 * An installed app is global and its webhooks see every channel, so managing apps needs `apps:write`
 * on all channels (a `null`-channel assignment) plus every permission handed to the app, as for API keys.
 */
export function assertGlobalAppsWrite(rpc: ApiContext, permissions: readonly string[] = []): void {
  const assignments = rpc.admin?.assignments ?? []
  const granted = permissions.filter((p) => isPermission(p))
  if (!canGrant(assignments, granted, null, "apps:write")) throw new RpcError("FORBIDDEN")
}
