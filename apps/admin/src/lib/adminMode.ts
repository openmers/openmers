import { readStored, writeStored } from "./storage"

export const ADMIN_MODE_STORAGE_KEY = "openmers.admin.mode"

export type AdminMode = "plain" | "agent"

/** Stored preference for `/`: plain admin unless the agent shell was chosen. */
export function getAdminMode(): AdminMode {
  return readStored(ADMIN_MODE_STORAGE_KEY) === "agent" ? "agent" : "plain"
}

export function setAdminMode(mode: AdminMode) {
  writeStored(ADMIN_MODE_STORAGE_KEY, mode)
}
