// What a buyer's order mail lists: items, totals, how it is paid, where it goes and a link to the
// order. Shared by `order_placed` and `payment_pending`. Every block is optional, so a row queued
// before a field was added still renders.

import { inEveryLanguage } from "../../../lib/locale"
import { m } from "../../../paraglide/messages.js"

export const orderSummaryTemplates = inEveryLanguage((t) => ({
  html:
    "{{#if lines}}<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }} — {{ total }}{{#each contents}}<br>" +
    "<small>{{ quantity }} &times; {{ name }}</small>{{/each}}" +
    "{{#each personalization}}<br>" +
    "<small>{{ label }}: {{ value }}</small>{{/each}}</li>{{/each}}</ul>" +
    `<p>${m.mail_subtotal({ subtotal: "{{ subtotal }}" }, t)}<br>` +
    `${m.mail_shipping({ shipping: "{{ shipping }}" }, t)}<br>` +
    `{{#if paymentFee}}${m.mail_payment_fee({ paymentFee: "{{ paymentFee }}" }, t)}<br>{{/if}}` +
    `{{#if tip}}${m.mail_tip({ tip: "{{ tip }}" }, t)}<br>{{/if}}` +
    `<strong>${m.mail_total({ total: "{{ total }}" }, t)}</strong>{{#if tax}}<br>` +
    `${m.mail_includes_tax({ tax: "{{ tax }}" }, t)}{{/if}}` +
    "{{#if discount}}<br>" +
    `${m.mail_discount_already_applied({ discount: "{{ discount }}" }, t)}{{/if}}` +
    "</p>{{/if}}" +
    `{{#if paymentMethod}}<p>${m.mail_payment({ paymentMethod: "{{ paymentMethod }}" }, t)}</p>{{/if}}` +
    `{{#if paymentTerms}}<p>${m.mail_payment_terms({ paymentTerms: "{{ paymentTerms }}" }, t)}</p>{{/if}}` +
    `{{#if address}}<p>${m.mail_delivery_address({}, t)}{{#each address}}<br>` +
    "{{ line }}{{/each}}" +
    "</p>{{/if}}" +
    `{{#if url}}<p><a href="{{ url }}">${m.mail_view_your_order({}, t)}</a></p>{{/if}}`,
  text:
    "{{#if lines}}{{#each lines}}- {{ name }} x {{ quantity }} - {{ total }}{{#each contents}}\n" +
    "  {{ quantity }} x {{ name }}{{/each}}" +
    "{{#each personalization}}\n" +
    "  {{ label }}: {{ value }}{{/each}}" +
    "\n{{/each}}" +
    "\n" +
    `${m.mail_subtotal({ subtotal: "{{ subtotal }}" }, t)}\n` +
    `${m.mail_shipping({ shipping: "{{ shipping }}" }, t)}\n` +
    `{{#if paymentFee}}${m.mail_payment_fee({ paymentFee: "{{ paymentFee }}" }, t)}\n{{/if}}` +
    `{{#if tip}}${m.mail_tip({ tip: "{{ tip }}" }, t)}\n{{/if}}` +
    `${m.mail_total({ total: "{{ total }}" }, t)}\n` +
    `{{#if tax}}${m.mail_includes_tax({ tax: "{{ tax }}" }, t)}\n{{/if}}` +
    `{{#if discount}}${m.mail_discount_already_applied({ discount: "{{ discount }}" }, t)}\n{{/if}}{{/if}}` +
    `{{#if paymentMethod}}${m.mail_payment({ paymentMethod: "{{ paymentMethod }}" }, t)}\n{{/if}}` +
    `{{#if paymentTerms}}${m.mail_payment_terms({ paymentTerms: "{{ paymentTerms }}" }, t)}\n{{/if}}` +
    "{{#if address}}\n" +
    `${m.mail_delivery_address({}, t)}\n` +
    "{{#each address}}{{ line }}\n{{/each}}{{/if}}" +
    "{{#if url}}\n" +
    `${m.mail_view_your_order_2({ url: "{{ url }}" }, t)}\n{{/if}}`,
}))
