// `company_approval_requested` asks the approvers of a company about an order; `company_approval_decided`
// brings the buyer the answer.

import { z } from "zod"
import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"
import type { NotificationTypeDefinition } from "./registry"

const requestedSchema = z.object({
  companyName: z.string(),
  buyerName: z.string(),
  note: z.string().optional(),
  lines: z.array(z.object({ name: z.string(), quantity: z.number().int().positive() })),
  total: z.string(),
  url: z.string().optional(),
})
const decidedSchema = z.object({
  companyName: z.string(),
  customerName: z.string(),
  approved: z.boolean(),
  reason: z.string().optional(),
  total: z.string(),
  url: z.string().optional(),
})

export type ApprovalRequestedData = z.infer<typeof requestedSchema>
export type ApprovalDecidedData = z.infer<typeof decidedSchema>

const company = "{{ companyName }}"
const total = "{{ total }}"

export const companyApprovalRequestedType = {
  code: "company_approval_requested",
  channels: ["email"] as const,
  dataSchema: requestedSchema,
  defaultTemplates: inEveryLanguage((t) => ({
    subject: m.mail_order_waits_for_your_approval({ company }, t),
    html:
      `<p>${m.mail_hello({}, t)}</p>` +
      `<p>${m.mail_buyer_asks_to_approve({ buyer: "<strong>{{ buyerName }}</strong>", company }, t)}</p>` +
      "{{#if note}}<p>{{ note }}</p>{{/if}}" +
      "<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }}</li>{{/each}}</ul>" +
      `<p>${m.mail_total({ total }, t)}</p>` +
      `{{#if url}}<p><a href="{{ url }}">${m.mail_review_the_order({}, t)}</a></p>{{/if}}`,
    text:
      `${m.mail_hello({}, t)}\n\n` +
      `${m.mail_buyer_asks_to_approve({ buyer: "{{ buyerName }}", company }, t)}\n` +
      "{{#if note}}{{ note }}\n{{/if}}\n" +
      "{{#each lines}}- {{ name }} x {{ quantity }}\n{{/each}}\n" +
      `${m.mail_total({ total }, t)}\n` +
      `{{#if url}}${m.mail_review_the_order({}, t)}: {{ url }}\n{{/if}}`,
  })),
  sample: {
    companyName: "Example Co",
    buyerName: "Ada Lovelace",
    note: "Needed before Friday",
    lines: [{ name: "Sample item", quantity: 10 }],
    total: "$1,200.00",
    url: "https://shop.example.com/account/company",
  } satisfies ApprovalRequestedData,
} satisfies NotificationTypeDefinition

export const companyApprovalDecidedType = {
  code: "company_approval_decided",
  channels: ["email"] as const,
  dataSchema: decidedSchema,
  defaultTemplates: inEveryLanguage((t) => {
    const yes = m.mail_your_order_for_company_was_approved({ company, total }, t)
    const no = m.mail_your_order_for_company_was_not_approved({ company, total }, t)
    const next = `{{#if approved}}${m.mail_place_the_order({}, t)}{{else}}${m.mail_open_the_order({}, t)}{{/if}}`
    return {
      subject: `{{#if approved}}${m.mail_your_order_was_approved({}, t)}{{else}}${m.mail_your_order_was_not_approved({}, t)}{{/if}}`,
      html:
        `<p>${m.mail_hi({ customerName: "{{ customerName }}" }, t)}</p>` +
        `<p>{{#if approved}}${yes}{{else}}${no}{{/if}}</p>` +
        "{{#if reason}}<p>{{ reason }}</p>{{/if}}" +
        `{{#if url}}<p><a href="{{ url }}">${next}</a></p>{{/if}}`,
      text:
        `${m.mail_hi({ customerName: "{{ customerName }}" }, t)}\n\n` +
        `{{#if approved}}${yes}{{else}}${no}{{/if}}\n` +
        "{{#if reason}}{{ reason }}\n{{/if}}" +
        `{{#if url}}${next}: {{ url }}\n{{/if}}`,
    }
  }),
  sample: {
    companyName: "Example Co",
    customerName: "Ada Lovelace",
    approved: true,
    total: "$1,200.00",
    url: "https://shop.example.com/account/company",
  } satisfies ApprovalDecidedData,
} satisfies NotificationTypeDefinition
