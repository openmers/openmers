// `company_rejected` notification: the store declined a pending company application; its admin
// members learn that the account was not approved.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const companyRejectedDataSchema = z.object({
  companyName: z.string(),
})

export type CompanyRejectedData = z.infer<typeof companyRejectedDataSchema>

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_company_account_was_not_approved({}, t),
  html:
    `<p>${m.mail_hello({}, t)}</p>` +
    `<p>${m.mail_the_application_for_the_company_account_was_not({ companyName: "<strong>{{ companyName }}</strong>" }, t)}</p>`,
  text:
    `${m.mail_hello({}, t)}\n` +
    `${m.mail_the_application_for_the_company_account_was_not({ companyName: "{{ companyName }}" }, t)}\n`,
}))

export const companyRejectedSample: CompanyRejectedData = { companyName: "Example Co" }

export const companyRejectedType = {
  code: "company_rejected",
  channels: ["email"] as const,
  dataSchema: companyRejectedDataSchema,
  defaultTemplates,
  sample: companyRejectedSample,
} satisfies NotificationTypeDefinition
