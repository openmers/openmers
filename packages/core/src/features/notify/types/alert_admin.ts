// `alert_admin` notification: global admins learn that a symptom rule fired during the alert check.
// The message carries only the rule code, its severity and the metric value; no customer, order or
// other personal data is ever included.
import { z } from "zod"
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

const en = {
  subject: "Alert: {{ severity }} {{ code }}",
  html:
    "<p>The alert rule <strong>{{ code }}</strong> fired with severity {{ severity }}.</p>" +
    "<p>Observed value: {{ value }}<br>Threshold: {{ threshold }}</p>",
  text:
    "The alert rule {{ code }} fired with severity {{ severity }}.\n\n" +
    "Observed value: {{ value }}\nThreshold: {{ threshold }}\n",
}

const tr = {
  subject: "Uyarı: {{ severity }} {{ code }}",
  html:
    "<p><strong>{{ code }}</strong> uyarı kuralı {{ severity }} düzeyinde tetiklendi.</p>" +
    "<p>Ölçülen değer: {{ value }}<br>Eşik: {{ threshold }}</p>",
  text:
    "{{ code }} uyarı kuralı {{ severity }} düzeyinde tetiklendi.\n\n" +
    "Ölçülen değer: {{ value }}\nEşik: {{ threshold }}\n",
}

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
  defaultTemplates: { en, tr },
  sample: alertAdminSample,
} satisfies NotificationTypeDefinition
