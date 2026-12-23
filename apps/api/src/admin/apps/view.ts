import { type AppInstallationRow, webhookUrls } from "@openmers/core"

/** Row → wire shape shared by the admin app routes (never includes the token hash). */
export function appView(row: AppInstallationRow) {
  return {
    id: row.publicId,
    appKey: row.appKey,
    kind: row.kind,
    name: row.name,
    manifestUrl: row.manifestUrl,
    appVersion: row.appVersion,
    permissions: row.permissions,
    channelIds: row.channelIds,
    tokenPrefix: row.tokenPrefix,
    status: row.status,
    trusted: row.trusted,
    agentToolsEnabled: row.agentToolsEnabled,
    disabledAgentTools: row.disabledAgentTools,
    webhookUrls: webhookUrls(row.manifest),
    webhooksSuspended: row.webhooksSuspendedAt !== null,
    version: row.version,
    createdAt: row.createdAt,
  }
}
