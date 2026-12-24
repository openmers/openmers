import type { TemplateTexts } from "./types"

/** English starting texts; general wording that every country's rules may add to. */
export const EN: TemplateTexts = {
  "distance-sales": {
    title: "Distance sales agreement",
    bodyMd: `The buyer, the goods, the prices and the delivery address are added above this text for every order.

## Parties
**Seller:** {{seller}}, {{address}}, {{email}}, [phone number], [company or tax number]

**Buyer:** the person who placed the order, as written in it.

## Goods and price
The order lists the goods, their prices with tax, the delivery cost and the way of payment.

## Delivery
We deliver to the address in the order within [number of days] days, and in any case within 30 days. We carry the risk of loss or damage until the goods reach you.

## Right of withdrawal
You may withdraw within {{days}} days of receiving the goods, without giving a reason. Write to {{email}} or use the return steps in the shop. We refund what you paid, including standard delivery, within 14 days and in the way you paid. Return shipping: [who pays].

## Exceptions
There is no right of withdrawal for goods made to your specification, goods that spoil quickly, sealed goods unsuitable for return for hygiene reasons once opened, and digital content already delivered. [Adjust to your products]

## Complaints and disputes
Write to {{email}} first. [Competent authority or court]
`,
  },
  "pre-information": {
    title: "Pre-contract information",
    bodyMd: `Please read this before you place the order. The checkout shows the goods, the prices with tax, the delivery cost and the total.

## Seller
{{seller}}, {{address}}, {{email}}, [phone number]

## Payment and delivery
The checkout lists the ways to pay. We deliver within [number of days] days, and in any case within 30 days.

## Right of withdrawal
You may withdraw within {{days}} days of receiving the goods, without giving a reason, by writing to {{email}} or using the return steps in the shop. We refund you within 14 days. Return shipping: [who pays].

## Goods without a right of withdrawal
[Name the goods in your shop, such as those made to order, or delete this part]

## Complaints
Write to {{email}}. [Authority a consumer can turn to]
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
Only what they need: the payment provider, carriers, e-mail and hosting services, our accountant and authorities. [Services outside your country and the basis for using them]

## How long
Order and invoice records as long as the law asks; the rest while it is needed. [Your retention periods]

## Your rights
You may ask for a copy of your data, have it corrected or deleted, object to its use and complain to the data protection authority. Write to {{email}}.
`,
  },
  returns: {
    title: "Return and refund policy",
    bodyMd: `## How long you have
You can return goods within {{days}} days of receiving them.

## How to return
1. Ask for a return in your account or on your order page, or write to {{email}}.
2. Pack the goods safely.
3. Send them to: {{address}}

Return shipping: [who pays].

## What cannot be returned
Goods made to order, goods that spoil quickly and opened goods that cannot be returned for hygiene reasons. [Adjust to your products]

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
The text published on the day you order applies to that order. [Applicable law and court]

## Contact
{{email}}
`,
  },
  shipping: {
    title: "Shipping policy",
    bodyMd: `## Times
We hand orders to the carrier within [number of days] working days; they usually arrive within [number of days] days.

## Cost
The checkout shows the cost before you pay. [Limit for free shipping, if you have one]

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
**Phone:** [phone number]
**Hours:** [days and hours]
`,
  },
  "legal-notice": {
    title: "Legal notice",
    bodyMd: `**Company:** {{seller}}
**Address:** {{address}}
**E-mail:** {{email}}
**Phone:** [phone number]
**Represented by:** [name]
**Register and number:** [register]
**Tax number:** [number]
`,
  },
}
