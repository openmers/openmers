// `export_ready` notification (05-ticaret/16-raporlama.md section 5): a queued CSV export finished
// and the requesting admin gets a short-lived download link. The link is signed at delivery time from
// the stored object key, never written to the outbox payload or `notification_log`.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

/** A download link stays valid as long as the export object lives. */
export const EXPORT_LINK_TTL_SECONDS = 86_400

export const exportReadyDataSchema = z.object({
  filename: z.string(),
  rows: z.number().int().nonnegative(),
  truncated: z.boolean(),
  scope: z.string(),
  objectKey: z.string(),
  url: z.string().optional(),
})

export type ExportReadyData = z.infer<typeof exportReadyDataSchema>

/** The stored object key of a parsed `export_ready` payload; `null` when it is not one. */
export function exportObjectKeyOf(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null
  const key = (data as { objectKey?: unknown }).objectKey
  return typeof key === "string" && key.length > 0 ? key : null
}

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_export_is_ready({ filename: "{{ filename }}" }, t),
  html:
    `<p>${m.mail_your_export_is_ready_rows({ filename: "<strong>{{ filename }}</strong>", rows: "{{ rows }}" }, t)}</p>` +
    `{{#if truncated}}<p>${m.mail_only_the_first_rows_are_included_narrow_the({ rows: "{{ rows }}" }, t)}</p>{{/if}}` +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_download_the_csv({}, t)}</a> ${m.mail_valid_for_24_hours({}, t)}</p>{{/if}}` +
    `<p>${m.mail_scope({ scope: "{{ scope }}" }, t)}</p>`,
  text:
    `${m.mail_your_export_is_ready_rows({ filename: "{{ filename }}", rows: "{{ rows }}" }, t)}\n` +
    `{{#if truncated}}${m.mail_only_the_first_rows_are_included_narrow_the({ rows: "{{ rows }}" }, t)}\n{{/if}}` +
    `{{#if url}}${m.mail_download_the_csv_valid_for_24_hours({ url: "{{ url }}" }, t)}\n{{/if}}` +
    `${m.mail_scope({ scope: "{{ scope }}" }, t)}\n`,
}))

/** Data used by admin previews and test sends; satisfies `exportReadyDataSchema`. */
export const exportReadySample: ExportReadyData = {
  filename: "orders-2026-01-01_2026-01-31.csv",
  rows: 120,
  truncated: false,
  scope: "channel main",
  objectKey: "private/exports/sample.csv",
  url: "https://example.com/storage/private/exports/sample.csv",
}

export const exportReadyType = {
  code: "export_ready",
  channels: ["email"] as const,
  dataSchema: exportReadyDataSchema,
  defaultTemplates,
  sample: exportReadySample,
} satisfies NotificationTypeDefinition
