import type { AuditActor } from "../audit"
import type { FieldsCtx } from "./types"

export function auditActorOf({ type, id }: FieldsCtx["actor"]): AuditActor {
  return type === "admin" || type === "app" || type === "apiKey" ? { type, id } : { type: "system" }
}
