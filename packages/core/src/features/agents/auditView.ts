import type { Agent } from "./types"

type AuditedAgent = Pick<
  Agent,
  | "name"
  | "category"
  | "triggerKind"
  | "cron"
  | "event"
  | "instructions"
  | "allowedTools"
  | "enabled"
>

/** Audit snapshot of an agent: instructions are summarized (length only), never dumped. */
export function agentAuditView(a: AuditedAgent) {
  return {
    name: a.name,
    category: a.category,
    triggerKind: a.triggerKind,
    cron: a.cron,
    event: a.event,
    enabled: a.enabled,
    allowedTools: a.allowedTools,
    instructions: { length: a.instructions.length },
  }
}
