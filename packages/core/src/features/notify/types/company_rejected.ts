// `company_rejected` notification: the store declined a pending company application; its admin
// members learn that the account was not approved.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

export const companyRejectedDataSchema = z.object({
  companyName: z.string(),
})

export type CompanyRejectedData = z.infer<typeof companyRejectedDataSchema>

const en = {
  subject: "Your company account was not approved",
  html:
    "<p>Hello,</p>" +
    "<p>The application for the company account <strong>{{ companyName }}</strong> " +
    "was not approved.</p>",
  text:
    "Hello,\n" + "The application for the company account {{ companyName }} was not approved.\n",
}

const tr = {
  subject: "Şirket hesabınız onaylanmadı",
  html:
    "<p>Merhaba,</p>" +
    "<p><strong>{{ companyName }}</strong> şirket hesabı başvurusu onaylanmadı.</p>",
  text: "Merhaba,\n{{ companyName }} şirket hesabı başvurusu onaylanmadı.\n",
}

export const companyRejectedSample: CompanyRejectedData = { companyName: "Example Co" }

export const companyRejectedType = {
  code: "company_rejected",
  channels: ["email"] as const,
  dataSchema: companyRejectedDataSchema,
  defaultTemplates: { en, tr },
  sample: companyRejectedSample,
} satisfies NotificationTypeDefinition
