// `alert_admin` notification: global admins learn that a symptom rule fired during the alert check.
// The message carries only the rule code, its severity and the metric value; no customer, order or
// other personal data is ever included.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const alertAdminDataSchema = z.object({
  code: z.string(),
  severity: z.string(),
  value: z.string(),
  threshold: z.string(),
})

export type AlertAdminData = z.infer<typeof alertAdminDataSchema>

export type AlertAdminSource = {
  code: string
  severity: string
  value: number
  threshold: number
}

export function buildAlertAdminData(source: AlertAdminSource): AlertAdminData {
  return {
    code: source.code,
    severity: source.severity,
    value: String(source.value),
    threshold: String(source.threshold),
  }
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_alert({ severity: "{{ severity }}", code: "{{ code }}" }, t),
  html:
    `<p>${m.mail_the_alert_rule_fired_with_severity({ code: "<strong>{{ code }}</strong>", severity: "{{ severity }}" }, t)}</p>` +
    `<p>${m.mail_observed_value({ value: "{{ value }}" }, t)}<br>` +
    `${m.mail_threshold({ threshold: "{{ threshold }}" }, t)}</p>`,
  text:
    `${m.mail_the_alert_rule_fired_with_severity({ code: "{{ code }}", severity: "{{ severity }}" }, t)}\n\n` +
    `${m.mail_observed_value({ value: "{{ value }}" }, t)}\n` +
    `${m.mail_threshold({ threshold: "{{ threshold }}" }, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `alertAdminDataSchema`. */
export const alertAdminSample: AlertAdminData = {
  code: "outbox_dead",
  severity: "critical",
  value: "2",
  threshold: "0",
}

export const alertAdminType = {
  code: "alert_admin",
  channels: ["email"] as const,
  dataSchema: alertAdminDataSchema,
  defaultTemplates,
  sample: alertAdminSample,
} satisfies NotificationTypeDefinition
