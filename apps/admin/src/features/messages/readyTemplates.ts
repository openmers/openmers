import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { m } from "../../paraglide/messages.js"
import { baseLocale, type Locale, locales } from "../../paraglide/runtime.js"

/** A ready message in the shop's language; everything is meant to be edited. */
export type ReadyTemplate = {
  id: string
  label: string
  description: string
  channel: "email"
  subject: string
  previewText: string
  blocks: MessageBlock[]
}

type Text = (inputs: Record<string, never>, options: { locale: Locale }) => string
type Written = {
  id: string
  label: string
  description: string
  subject?: Text
  body?: Text
  products?: "newest" | "bestsellers"
  count?: number
}

const TEMPLATES: Written[] = [
  { id: "blank", label: m.blank(), description: m.start_with_an_empty_e_mail() },
  {
    id: "new_product",
    label: m.new_product(),
    description: m.introduce_one_product_a_picture_why_it_is(),
    subject: m.mail_new_product_subject,
    body: m.mail_new_product_body,
    products: "newest",
    count: 1,
  },
  {
    id: "new_collection",
    label: m.new_collection(),
    description: m.show_what_is_new_this_season_and_link(),
    subject: m.mail_new_collection_subject,
    body: m.mail_new_collection_body,
    products: "newest",
  },
  {
    id: "sale",
    label: m.sale(),
    description: m.announce_a_discount_set_it_up_under_promotions(),
    subject: m.mail_sale_subject,
    body: m.mail_sale_body,
    products: "bestsellers",
  },
  {
    id: "favourites",
    label: m.customer_favourites(),
    description: m.point_to_the_products_others_buy_most(),
    subject: m.mail_favourites_subject,
    body: m.mail_favourites_body,
    products: "bestsellers",
    count: 6,
  },
  {
    id: "come_back",
    label: m.come_back(),
    description: m.write_to_customers_who_have_not_ordered_for(),
    subject: m.mail_come_back_subject,
    body: m.mail_come_back_body,
    products: "newest",
  },
]

/** The texts end with a link, which becomes the button. */
const LAST_LINK = /<p><a href="([^"]*)">([^<]*)<\/a><\/p>$/

function blocksOf(html: string, { products, count = 4 }: Written): MessageBlock[] {
  const [, url = "/", label = ""] = LAST_LINK.exec(html) ?? []
  return [
    { type: "text", html: html.replace(LAST_LINK, "") },
    ...(products ? [{ type: "products" as const, pick: { from: products }, count }] : []),
    ...(label ? [{ type: "button" as const, label, url }] : []),
  ]
}

/** In the shop's language when the panel speaks it too, else in English. */
export function readyTemplates(lang: string | undefined): ReadyTemplate[] {
  const main = lang?.toLowerCase().split("-")[0]
  const locale = locales.find((known) => known === main) ?? baseLocale
  return TEMPLATES.map((template) => ({
    id: template.id,
    label: template.label,
    description: template.description,
    channel: "email",
    subject: template.subject?.({}, { locale }) ?? "",
    previewText: "",
    blocks: blocksOf(template.body?.({}, { locale }) ?? "", template),
  }))
}
