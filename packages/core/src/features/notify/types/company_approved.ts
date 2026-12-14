// `company_approved` notification: the store approved a company application; its admin members
// learn that the account can place orders.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

export const companyApprovedDataSchema = z.object({
  companyName: z.string(),
})

export type CompanyApprovedData = z.infer<typeof companyApprovedDataSchema>

const en = {
  subject: "Your company account was approved",
  html:
    "<p>Hello,</p>" +
    "<p>The company account <strong>{{ companyName }}</strong> has been approved. " +
    "You can now place orders with this company.</p>",
  text:
    "Hello,\n" +
    "The company account {{ companyName }} has been approved. " +
    "You can now place orders with this company.\n",
}

const tr = {
  subject: "Şirket hesabınız onaylandı",
  html:
    "<p>Merhaba,</p>" +
    "<p><strong>{{ companyName }}</strong> şirket hesabı onaylandı. " +
    "Artık bu şirketle sipariş verebilirsiniz.</p>",
  text:
    "Merhaba,\n" +
    "{{ companyName }} şirket hesabı onaylandı. " +
    "Artık bu şirketle sipariş verebilirsiniz.\n",
}

export const companyApprovedSample: CompanyApprovedData = { companyName: "Example Co" }

export const companyApprovedType = {
  code: "company_approved",
  channels: ["email"] as const,
  dataSchema: companyApprovedDataSchema,
  defaultTemplates: { en, tr },
  sample: companyApprovedSample,
} satisfies NotificationTypeDefinition
