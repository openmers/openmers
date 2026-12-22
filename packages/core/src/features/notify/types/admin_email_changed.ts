// `admin_email_changed` notification: tells the old address that it no longer signs in, so a change
// the admin did not make is noticed. It carries no link or secret.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

const adminEmailChangedDataSchema = z.object({ name: z.string(), newEmail: z.string() })

const en = {
  subject: "Your store admin e-mail was changed",
  html:
    "<p>Hello {{ name }},</p><p>Your store admin sign-in address is now {{ newEmail }}. This address no longer works for signing in.</p>" +
    "<p>If you did not make this change, tell another administrator of the store right away.</p>",
  text:
    "Hello {{ name }},\nYour store admin sign-in address is now {{ newEmail }}. This address no longer works for signing in.\n" +
    "If you did not make this change, tell another administrator of the store right away.\n",
}

const tr = {
  subject: "Mağaza yönetimi e-postanız değişti",
  html:
    "<p>Merhaba {{ name }},</p><p>Mağaza yönetimine artık {{ newEmail }} adresiyle giriyorsunuz. Bu adres giriş için kullanılamaz.</p>" +
    "<p>Bu değişikliği siz yapmadıysanız mağazanın başka bir yöneticisine hemen haber verin.</p>",
  text:
    "Merhaba {{ name }},\nMağaza yönetimine artık {{ newEmail }} adresiyle giriyorsunuz. Bu adres giriş için kullanılamaz.\n" +
    "Bu değişikliği siz yapmadıysanız mağazanın başka bir yöneticisine hemen haber verin.\n",
}

export const adminEmailChangedType = {
  code: "admin_email_changed",
  channels: ["email"] as const,
  dataSchema: adminEmailChangedDataSchema,
  defaultTemplates: { en, tr },
  sample: { name: "Ada", newEmail: "ada.new@example.com" },
} satisfies NotificationTypeDefinition
