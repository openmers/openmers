// What a buyer's order mail lists: items, totals, how it is paid, where it goes and a link to the
// order. Shared by `order_placed` and `payment_pending`. Every block is optional, so a row queued
// before a field was added still renders.

const en = {
  html:
    "{{#if lines}}<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }} — {{ total }}" +
    "{{#each contents}}<br><small>{{ quantity }} &times; {{ name }}</small>{{/each}}" +
    "{{#each personalization}}<br><small>{{ label }}: {{ value }}</small>{{/each}}</li>" +
    "{{/each}}</ul>" +
    "<p>Subtotal: {{ subtotal }}<br>" +
    "Shipping: {{ shipping }}<br>" +
    "{{#if paymentFee}}Payment fee: {{ paymentFee }}<br>{{/if}}{{#if tip}}Tip: {{ tip }}<br>{{/if}}" +
    "<strong>Total: {{ total }}</strong>" +
    "{{#if tax}}<br>Includes tax: {{ tax }}{{/if}}" +
    "{{#if discount}}<br>Discount already applied: {{ discount }}{{/if}}</p>{{/if}}" +
    "{{#if paymentMethod}}<p>Payment: {{ paymentMethod }}</p>{{/if}}" +
    "{{#if paymentTerms}}<p>Payment terms: {{ paymentTerms }}</p>{{/if}}" +
    "{{#if address}}<p>Delivery address:{{#each address}}<br>{{ line }}{{/each}}</p>{{/if}}" +
    '{{#if url}}<p><a href="{{ url }}">View your order</a></p>{{/if}}',
  text:
    "{{#if lines}}{{#each lines}}- {{ name }} x {{ quantity }} - {{ total }}" +
    "{{#each contents}}\n  {{ quantity }} x {{ name }}{{/each}}" +
    "{{#each personalization}}\n  {{ label }}: {{ value }}{{/each}}\n{{/each}}" +
    "\nSubtotal: {{ subtotal }}\n" +
    "Shipping: {{ shipping }}\n{{#if paymentFee}}Payment fee: {{ paymentFee }}\n{{/if}}{{#if tip}}Tip: {{ tip }}\n{{/if}}" +
    "Total: {{ total }}\n" +
    "{{#if tax}}Includes tax: {{ tax }}\n{{/if}}" +
    "{{#if discount}}Discount already applied: {{ discount }}\n{{/if}}{{/if}}" +
    "{{#if paymentMethod}}Payment: {{ paymentMethod }}\n{{/if}}" +
    "{{#if paymentTerms}}Payment terms: {{ paymentTerms }}\n{{/if}}" +
    "{{#if address}}\nDelivery address:\n{{#each address}}{{ line }}\n{{/each}}{{/if}}" +
    "{{#if url}}\nView your order: {{ url }}\n{{/if}}",
}

const tr = {
  html:
    "{{#if lines}}<ul>{{#each lines}}<li>{{ name }} &times; {{ quantity }} — {{ total }}" +
    "{{#each contents}}<br><small>{{ quantity }} &times; {{ name }}</small>{{/each}}" +
    "{{#each personalization}}<br><small>{{ label }}: {{ value }}</small>{{/each}}</li>" +
    "{{/each}}</ul>" +
    "<p>Ara toplam: {{ subtotal }}<br>" +
    "Kargo: {{ shipping }}<br>" +
    "{{#if paymentFee}}Ödeme ücreti: {{ paymentFee }}<br>{{/if}}{{#if tip}}Bahşiş: {{ tip }}<br>{{/if}}" +
    "<strong>Toplam: {{ total }}</strong>" +
    "{{#if tax}}<br>Dahil olan vergi: {{ tax }}{{/if}}" +
    "{{#if discount}}<br>Uygulanan indirim: {{ discount }}{{/if}}</p>{{/if}}" +
    "{{#if paymentMethod}}<p>Ödeme: {{ paymentMethod }}</p>{{/if}}" +
    "{{#if paymentTerms}}<p>Ödeme koşulları: {{ paymentTerms }}</p>{{/if}}" +
    "{{#if address}}<p>Teslimat adresi:{{#each address}}<br>{{ line }}{{/each}}</p>{{/if}}" +
    '{{#if url}}<p><a href="{{ url }}">Siparişinizi görüntüleyin</a></p>{{/if}}',
  text:
    "{{#if lines}}{{#each lines}}- {{ name }} x {{ quantity }} - {{ total }}" +
    "{{#each contents}}\n  {{ quantity }} x {{ name }}{{/each}}" +
    "{{#each personalization}}\n  {{ label }}: {{ value }}{{/each}}\n{{/each}}" +
    "\nAra toplam: {{ subtotal }}\n" +
    "Kargo: {{ shipping }}\n{{#if paymentFee}}Ödeme ücreti: {{ paymentFee }}\n{{/if}}{{#if tip}}Bahşiş: {{ tip }}\n{{/if}}" +
    "Toplam: {{ total }}\n" +
    "{{#if tax}}Dahil olan vergi: {{ tax }}\n{{/if}}" +
    "{{#if discount}}Uygulanan indirim: {{ discount }}\n{{/if}}{{/if}}" +
    "{{#if paymentMethod}}Ödeme: {{ paymentMethod }}\n{{/if}}" +
    "{{#if paymentTerms}}Ödeme koşulları: {{ paymentTerms }}\n{{/if}}" +
    "{{#if address}}\nTeslimat adresi:\n{{#each address}}{{ line }}\n{{/each}}{{/if}}" +
    "{{#if url}}\nSiparişinizi görüntüleyin: {{ url }}\n{{/if}}",
}

export const orderSummaryTemplates = { en, tr }
