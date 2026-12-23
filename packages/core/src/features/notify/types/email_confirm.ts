// `email_confirm` notification: the owner of an address typed into a form agrees to what was asked for,
// a back-in-stock notice or marketing mail. The link's signed token is never logged.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

export const emailConfirmDataSchema = z.object({
  url: z.string(),
  /** Set for a back-in-stock request; without it the mail asks about marketing mail. */
  productName: z.string().optional(),
})

export type EmailConfirmData = z.infer<typeof emailConfirmDataSchema>

const en = {
  subject: "Please confirm your e-mail address",
  html:
    "{{#if productName}}<p>You asked us to write to you when <strong>{{ productName }}</strong> is " +
    "back in stock.</p>{{else}}<p>You asked to receive our news and offers by e-mail.</p>{{/if}}" +
    '<p><a href="{{ url }}">Yes, this is my address</a></p>' +
    "<p>The link works for 7 days. If this was not you, ignore this e-mail and we will not write again.</p>",
  text:
    "{{#if productName}}You asked us to write to you when {{ productName }} is back in stock." +
    "{{else}}You asked to receive our news and offers by e-mail.{{/if}}\n\n" +
    "Yes, this is my address: {{ url }}\n\n" +
    "The link works for 7 days. If this was not you, ignore this e-mail and we will not write again.\n",
}

const tr = {
  subject: "E-posta adresinizi onaylayın",
  html:
    "{{#if productName}}<p><strong>{{ productName }}</strong> yeniden stoğa girince size yazmamızı " +
    "istediniz.</p>{{else}}<p>Haber ve kampanyalarımızı e-postayla almak istediniz.</p>{{/if}}" +
    '<p><a href="{{ url }}">Evet, bu adres benim</a></p>' +
    "<p>Bağlantı 7 gün geçerlidir. Bunu siz istemediyseniz bu e-postayı yok sayın; size bir daha yazmayız.</p>",
  text:
    "{{#if productName}}{{ productName }} yeniden stoğa girince size yazmamızı istediniz." +
    "{{else}}Haber ve kampanyalarımızı e-postayla almak istediniz.{{/if}}\n\n" +
    "Evet, bu adres benim: {{ url }}\n\n" +
    "Bağlantı 7 gün geçerlidir. Bunu siz istemediyseniz bu e-postayı yok sayın; size bir daha yazmayız.\n",
}

/** Data used by admin previews and test sends; satisfies `emailConfirmDataSchema`. */
export const emailConfirmSample: EmailConfirmData = {
  url: "https://shop.example.com/confirm-email?token=sample",
  productName: "Sample item",
}

export const emailConfirmType = {
  code: "email_confirm",
  channels: ["email"] as const,
  dataSchema: emailConfirmDataSchema,
  defaultTemplates: { en, tr },
  sample: emailConfirmSample,
} satisfies NotificationTypeDefinition
