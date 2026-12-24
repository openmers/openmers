// `company_approved` notification: the store approved a company application; its admin members
// learn that the account can place orders.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

export const companyApprovedDataSchema = z.object({
  companyName: z.string(),
})

export type CompanyApprovedData = z.infer<typeof companyApprovedDataSchema>

const defaultTemplates = inEveryLanguage((t) => ({
  subject: m.mail_your_company_account_was_approved({}, t),
  html:
    `<p>${m.mail_hello({}, t)}</p>` +
    `<p>${m.mail_the_company_account_has_been_approved_you_can({ companyName: "<strong>{{ companyName }}</strong>" }, t)}</p>`,
  text:
    `${m.mail_hello({}, t)}\n` +
    `${m.mail_the_company_account_has_been_approved_you_can({ companyName: "{{ companyName }}" }, t)}\n`,
}))

export const companyApprovedSample: CompanyApprovedData = { companyName: "Example Co" }

export const companyApprovedType = {
  code: "company_approved",
  channels: ["email"] as const,
  dataSchema: companyApprovedDataSchema,
  defaultTemplates,
  sample: companyApprovedSample,
} satisfies NotificationTypeDefinition
