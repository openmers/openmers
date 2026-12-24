// `order_link` notification: someone who lost the order mail asked for the link to the order's page.
import { z } from "zod"
import type { NotificationTypeDefinition } from "./registry"

const orderLinkDataSchema = z.object({
  number: z.string(),
  customerName: z.string(),
  /** Order id, turned into `url` at send time (see `orderLink.ts`). */
  order: z.string().optional(),
  accountOrder: z.string().optional(),
  url: z.string().optional(),
})

const en = {
  subject: "Your order {{ number }}",
  html:
    "<p>Hi {{ customerName }},</p>" +
    "<p>You asked for the page of your order <strong>{{ number }}</strong>.</p>" +
    '{{#if url}}<p><a href="{{ url }}">View your order</a></p>{{/if}}' +
    "<p>If it was not you, you can ignore this e-mail.</p>",
  text:
    "Hi {{ customerName }},\n\n" +
    "You asked for the page of your order {{ number }}.\n" +
    "{{#if url}}\nView your order: {{ url }}\n{{/if}}" +
    "\nIf it was not you, you can ignore this e-mail.\n",
}

const tr = {
  subject: "{{ number }} numaralı siparişiniz",
  html:
    "<p>Merhaba {{ customerName }},</p>" +
    "<p><strong>{{ number }}</strong> numaralı siparişinizin sayfasını istediniz.</p>" +
    '{{#if url}}<p><a href="{{ url }}">Siparişinizi görüntüleyin</a></p>{{/if}}' +
    "<p>Bunu siz istemediyseniz bu e-postayı dikkate almayın.</p>",
  text:
    "Merhaba {{ customerName }},\n\n" +
    "{{ number }} numaralı siparişinizin sayfasını istediniz.\n" +
    "{{#if url}}\nSiparişinizi görüntüleyin: {{ url }}\n{{/if}}" +
    "\nBunu siz istemediyseniz bu e-postayı dikkate almayın.\n",
}

export const orderLinkType = {
  code: "order_link",
  channels: ["email"] as const,
  dataSchema: orderLinkDataSchema,
  defaultTemplates: { en, tr },
  sample: {
    number: "ORD-1001",
    customerName: "Ada Lovelace",
    url: "https://shop.example.com/order",
  } satisfies z.infer<typeof orderLinkDataSchema>,
} satisfies NotificationTypeDefinition
