import type { DocumentKind } from "../types"

const PERSONALIZATION = `{{#each personalization}}
          <div class="personalization">{{ label }}: {{ value }}</div>
        {{/each}}`

const CONTENTS = `{{#each contents}}
          <div class="personalization">{{ quantity }} × {{ name }} ({{ sku }})</div>
        {{/each}}`

/** Logo, shop, title and order number; the address on the right. `title` is a label's name. */
export const headerSource = (title: string) => `<header>
  <div>
    {{#if shop.logo}}<img src="{{ shop.logo }}" alt="{{ shop.name }}" height="48">{{/if}}
    <div class="brand">{{ shop.name }}</div>
    <h1>{{ label.${title} }}</h1>
    <div class="meta">{{ label.order }} #{{ order.number }} · {{ label.date }} {{ order.date }}</div>
  </div>
  {{#if shop.address}}<div class="meta">{{#each shop.address}}<div>{{ line }}</div>{{/each}}</div>{{/if}}
</header>
`

export const SHIP_TO_SOURCE = `{{#if shipTo}}<section class="address">
  <h2>{{ label.shipTo }}</h2>
  {{#each shipTo}}<div>{{ line }}</div>{{/each}}
</section>{{/if}}
`

/** What was bought and what it cost: the lines, then the totals. */
export const PRICED_LINES_SOURCE = `<table>
  <thead>
    <tr>
      <th>{{ label.item }}</th>
      <th>{{ label.sku }}</th>
      <th class="num">{{ label.qty }}</th>
      <th class="num">{{ label.unitPrice }}</th>
      <th class="num">{{ label.lineTotal }}</th>
    </tr>
  </thead>
  <tbody>
    {{#each lines}}<tr>
      <td>{{ name }}
        ${PERSONALIZATION}
      </td>
      <td>{{ sku }}</td>
      <td class="num">{{ quantity }}</td>
      <td class="num">{{ unitPrice }}</td>
      <td class="num">{{ total }}</td>
    </tr>{{/each}}
  </tbody>
</table>
<dl>
  <dt>{{ label.discount }}</dt><dd>{{ discount }}</dd>
  <dt>{{ label.shipping }}</dt><dd>{{ shipping }}</dd>
  {{#if paymentFee}}<dt>{{ label.paymentFee }}</dt><dd>{{ paymentFee }}</dd>{{/if}}
  {{#if tip}}<dt>{{ label.tip }}</dt><dd>{{ tip }}</dd>{{/if}}
  <dt>{{ label.tax }}</dt><dd>{{ tax }}</dd>
  <dt><strong>{{ label.total }}</strong></dt><dd><strong>{{ total }}</strong></dd>
</dl>
`

/** Quantities only, never a price column. */
const itemsSource = (shelf: boolean) => `<table>
  <thead>
    <tr>
      <th>{{ label.item }}</th>
      <th>{{ label.sku }}</th>
      ${shelf ? "{{#if hasShelves}}<th>{{ label.shelf }}</th>{{/if}}" : ""}
      <th class="num">{{ label.qty }}</th>
    </tr>
  </thead>
  <tbody>
    {{#each lines}}<tr>
      <td>{{ name }}
        ${PERSONALIZATION}
        ${CONTENTS}
      </td>
      <td>{{ sku }}</td>
      ${shelf ? "{{#if hasShelves}}<td>{{ shelf }}</td>{{/if}}" : ""}
      <td class="num">{{ quantity }}</td>
    </tr>{{/each}}
  </tbody>
</table>
`

/** The built-in documents, written in the language a shop edits them in. */
export const BUILT_IN_SOURCES: Record<DocumentKind, string> = {
  order_summary: headerSource("orderSummary") + SHIP_TO_SOURCE + PRICED_LINES_SOURCE,
  packing_slip: headerSource("packingSlip") + SHIP_TO_SOURCE + itemsSource(true),
  delivery_note:
    headerSource("deliveryNote") +
    SHIP_TO_SOURCE +
    itemsSource(false) +
    `<div class="sign">
  <div>{{ label.deliveryDate }}</div>
  <div>{{ label.signature }}</div>
</div>
`,
}
