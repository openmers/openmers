import { m } from "../../paraglide/messages.js"
import { baseLocale, type Locale, locales } from "../../paraglide/runtime.js"

/** Starting points for a marketing e-mail, in the shop's language; everything is meant to be edited. */
export type MailTemplate = {
  id: string
  label: string
  description: string
  subject: string
  body: string
}

type Text = (inputs: Record<string, never>, options: { locale: Locale }) => string

const TEMPLATES: { id: string; label: string; description: string; subject?: Text; body?: Text }[] =
  [
    { id: "blank", label: m.blank(), description: m.start_with_an_empty_e_mail() },
    {
      id: "new_product",
      label: m.new_product(),
      description: m.introduce_one_product_a_picture_why_it_is(),
      subject: m.mail_new_product_subject,
      body: m.mail_new_product_body,
    },
    {
      id: "new_collection",
      label: m.new_collection(),
      description: m.show_what_is_new_this_season_and_link(),
      subject: m.mail_new_collection_subject,
      body: m.mail_new_collection_body,
    },
    {
      id: "sale",
      label: m.sale(),
      description: m.announce_a_discount_set_it_up_under_promotions(),
      subject: m.mail_sale_subject,
      body: m.mail_sale_body,
    },
    {
      id: "favourites",
      label: m.customer_favourites(),
      description: m.point_to_the_products_others_buy_most(),
      subject: m.mail_favourites_subject,
      body: m.mail_favourites_body,
    },
    {
      id: "come_back",
      label: m.come_back(),
      description: m.write_to_customers_who_have_not_ordered_for(),
      subject: m.mail_come_back_subject,
      body: m.mail_come_back_body,
    },
  ]

/** In the shop's language when the panel speaks it too, else in English. */
export function mailTemplates(lang: string | undefined): MailTemplate[] {
  const main = lang?.toLowerCase().split("-")[0]
  const locale = locales.find((known) => known === main) ?? baseLocale
  return TEMPLATES.map(({ subject, body, ...template }) => ({
    ...template,
    subject: subject?.({}, { locale }) ?? "",
    body: body?.({}, { locale }) ?? "",
  }))
}
