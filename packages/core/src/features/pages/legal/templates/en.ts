import type { TemplateTexts } from "./types"

/** English starting texts; general wording that every country's rules may add to. */
export const EN: TemplateTexts = {
  "distance-sales": {
    title: "Distance sales agreement",
    bodyMd: `## Parties
**Seller:** {{seller}}
**Address:** {{address}}
**E-mail:** {{email}}
**Phone:** {{phone}}
**Tax and register numbers:** {{tax_id}}

**Buyer:** {{buyer_name}}
**Address:** {{billing_address}}
**Phone:** {{buyer_phone}}
**E-mail:** {{buyer_email}}

## Goods and price
**Order:** {{order_number}}, {{order_date}}
**Goods:** {{order_items}}
**Delivery cost:** {{shipping_fee}}
**Total with tax:** {{order_total}}
**Way of payment:** {{payment_method}}

## Delivery
**Delivery address:** {{shipping_address}}

We deliver to this address within 30 days at the latest. We carry the risk of loss or damage until the goods reach you.

## Right of withdrawal
You may withdraw within {{days}} days of receiving the goods, without giving a reason. To do so, {{return_steps}}. We refund what you paid, including standard delivery, within 14 days and in the way you paid.

{{return_fees}}

## Exceptions
There is no right of withdrawal for goods made to your specification, goods that spoil quickly, sealed goods unsuitable for return for hygiene reasons once opened, and digital content already delivered.

## Complaints and disputes
Write to {{email}} first. If we cannot settle it, you can turn to the consumer authority or the court where you live.
`,
  },
  "pre-information": {
    title: "Pre-contract information",
    bodyMd: `Please read this before you place the order. The checkout shows the goods, the prices with tax, the delivery cost and the total.

## Seller
**Company:** {{seller}}
**Address:** {{address}}
**E-mail:** {{email}}
**Phone:** {{phone}}
**Tax and register numbers:** {{tax_id}}

## Payment and delivery
The checkout lists the ways to pay. We deliver within 30 days at the latest.

## Right of withdrawal
You may withdraw within {{days}} days of receiving the goods, without giving a reason. To do so, {{return_steps}}. We refund you within 14 days.

{{return_fees}}

## Goods without a right of withdrawal
Goods made to your specification, goods that spoil quickly, sealed goods unsuitable for return for hygiene reasons once opened, and digital content already delivered.

## Complaints
Write to {{email}}. If we cannot settle it, you can turn to the consumer authority or the court where you live.
`,
  },
  privacy: {
    title: "Privacy policy",
    bodyMd: `## Who we are
{{seller}}, {{address}}, {{email}}

## What we collect
- Name, e-mail, phone and addresses
- Your orders, how you paid and invoice details. Card details go to the payment provider; we do not keep them.
- Pages visited, type of device and cookies

## Why
- To prepare, deliver and take back orders: our contract with you
- To keep invoices: legal duty
- To keep the shop safe and make it better: legitimate interest
- To send offers: your consent, which you can withdraw with the link in every e-mail

## Who we share it with
Only what they need: the payment provider, carriers, e-mail and hosting services, our accountant and authorities. Where a service is outside your country, we use the safeguards the law asks for.

## How long
Order and invoice records as long as the law asks; the rest while it is needed. After that we delete it or make it anonymous.

## Your rights
You may ask for a copy of your data, have it corrected or deleted, object to its use and complain to the data protection authority. Write to {{email}}.
`,
  },
  returns: {
    title: "Return and refund policy",
    bodyMd: `## How long you have
You can return goods within {{days}} days of receiving them.

## How to return
1. Tell us first: {{return_steps}}.
2. Pack the goods safely.
3. Once we approve, send them to: {{address}}

{{return_fees}}

## What cannot be returned
Goods made to order, goods that spoil quickly and opened goods that cannot be returned for hygiene reasons.

## Refunds
We refund you within 14 days, in the way you paid. Your bank may need a few more days.

## Damaged or wrong goods
Write to us right away; we replace them or refund you at our cost.
`,
  },
  terms: {
    title: "Terms of service",
    bodyMd: `By using this shop you agree to these terms. It is run by {{seller}}.

## Your account
Give correct details and keep your password safe. Tell us if somebody else uses your account.

## Orders and prices
The price shown when you order applies. If a price is plainly wrong or goods have run out, we tell you and refund what you paid.

## Fair use
Do not use the shop for anything unlawful, against the rights of others or in a way that disturbs it.

## Our content
Texts, pictures and logos belong to {{seller}} or to those who let us use them.

## Liability
We work to keep the shop available but are not liable for outages outside our control. Nothing here limits your rights as a consumer.

## Changes and law
The text published on the day you order applies to that order. The law of the country we are based in applies; the protection your own country gives you as a consumer stays.

## Contact
{{email}}
`,
  },
  shipping: {
    title: "Shipping policy",
    bodyMd: `## Times
We prepare your order and hand it to the carrier. It reaches you within 30 days at the latest.

**We deliver to:** {{shipping_countries}}

## Cost
The checkout shows the cost before you pay.

## Tracking
You get the tracking number by e-mail when the order is on its way.

## Damaged parcels
Note the damage with the carrier and write to {{email}}.
`,
  },
  contact: {
    title: "Contact information",
    bodyMd: `**{{seller}}**

**Address:** {{address}}
**E-mail:** {{email}}
**Phone:** {{phone}}
**Tax and register numbers:** {{tax_id}}
`,
  },
  "legal-notice": {
    title: "Legal notice",
    bodyMd: `**Company:** {{seller}}
**Address:** {{address}}
**E-mail:** {{email}}
**Phone:** {{phone}}
**Tax and register numbers:** {{tax_id}}
**Represented by:** [name]
`,
  },
}
