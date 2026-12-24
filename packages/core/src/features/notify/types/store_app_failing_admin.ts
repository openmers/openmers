// `store_app_failing_admin` notification: one of the shop's own small apps keeps failing. Nobody else looks
// after such an app, so the owners hear of it before its buyers or staff do.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

const dataSchema = z.object({ name: z.string(), error: z.string(), link: z.string() })

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_is_not_working({ name: "{{ name }}" }, t),
  html:
    `<p>${m.mail_your_shops_own_app_keeps_failing({ name: "<strong>{{ name }}</strong>" }, t)}</p>` +
    `<p>${m.mail_what_went_wrong({ error: "{{ error }}" }, t)}</p>` +
    `<p><a href="{{ link }}">${m.mail_open_your_apps({}, t)}</a>${m.mail_the_agent_can_prepare_a_repair_or_you({}, t)}</p>`,
  text:
    `${m.mail_your_shops_own_app_keeps_failing({ name: "{{ name }}" }, t)}\n\n` +
    `${m.mail_what_went_wrong({ error: "{{ error }}" }, t)}\n\n` +
    `${m.mail_open_your_apps_2({ link: "{{ link }}" }, t)}\n` +
    `${m.mail_the_agent_can_prepare_a_repair_or_you_2({}, t)}\n`,
}))

export const storeAppFailingAdminType = {
  code: "store_app_failing_admin",
  channels: ["email"] as const,
  dataSchema,
  defaultTemplates,
  sample: {
    name: "Parcel tracking",
    error: "api.example.com: could not be reached",
    link: "https://example.com/admin/settings/apps",
  },
} satisfies NotificationTypeDefinition
