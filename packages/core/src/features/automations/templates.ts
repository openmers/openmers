import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { type Locale, localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import type { AutomationTrigger, MessageInput } from "./types"

type Text = (inputs: object, options: { locale: Locale }) => string
type Mail = readonly [subject: Text, title: Text, text: Text]
type Part = "shop" | "cart" | "checkout" | "discount" | "products"
type Step = { mail: Mail; wait: number; parts: Part[]; order?: number; unlessOrdered?: boolean }

export type AutomationTemplate = {
  key: string
  category: "recover" | "welcome" | "purchase" | "appreciation"
  name: string
  about: string
  trigger: AutomationTrigger
  messages: MessageInput[]
}

const DAY = 24
const welcome: Mail = [m.at_welcome_subject, m.at_welcome_title, m.at_welcome_text]

const TEMPLATES: readonly {
  key: string
  category: AutomationTemplate["category"]
  name: Text
  about: Text
  trigger: AutomationTrigger
  steps: Step[]
}[] = [
  {
    key: "cart",
    category: "recover",
    name: m.at_cart_name,
    about: m.at_cart_about,
    trigger: "cart_abandoned",
    steps: [
      {
        mail: [m.at_cart_subject, m.at_cart_title, m.at_cart_text],
        wait: 10,
        parts: ["cart", "products"],
      },
    ],
  },
  {
    key: "checkout",
    category: "recover",
    name: m.at_checkout_name,
    about: m.at_checkout_about,
    trigger: "checkout_abandoned",
    steps: [
      {
        mail: [m.at_checkout_subject, m.at_checkout_title, m.at_checkout_text],
        wait: 10,
        parts: ["checkout"],
      },
    ],
  },
  {
    key: "browse",
    category: "recover",
    name: m.at_browse_name,
    about: m.at_browse_about,
    trigger: "product_viewed",
    steps: [
      {
        mail: [m.at_browse_subject, m.at_browse_title, m.at_browse_text],
        wait: DAY,
        parts: ["cart", "products"],
      },
    ],
  },
  {
    key: "series",
    category: "welcome",
    name: m.at_series_name,
    about: m.at_series_about,
    trigger: "subscribed",
    steps: [
      { mail: welcome, wait: 0, parts: ["discount", "shop"] },
      {
        mail: [m.at_favourites_subject, m.at_favourites_title, m.at_favourites_text],
        wait: DAY,
        parts: ["products", "shop"],
      },
      {
        mail: [m.at_reminder_subject, m.at_reminder_title, m.at_reminder_text],
        wait: 2 * DAY,
        parts: ["discount", "shop"],
        unlessOrdered: true,
      },
    ],
  },
  {
    key: "welcome",
    category: "welcome",
    name: m.at_welcome_name,
    about: m.at_welcome_about,
    trigger: "subscribed",
    steps: [{ mail: welcome, wait: 0, parts: ["discount", "products"] }],
  },
  {
    key: "thanks",
    category: "purchase",
    name: m.at_thanks_name,
    about: m.at_thanks_about,
    trigger: "order_placed",
    steps: [
      {
        mail: [m.at_thanks_subject, m.at_thanks_title, m.at_thanks_text],
        wait: DAY,
        parts: ["shop"],
        order: 1,
      },
      {
        mail: [m.at_thanks_again_subject, m.at_thanks_again_title, m.at_thanks_again_text],
        wait: 0,
        parts: ["shop"],
        order: 2,
      },
    ],
  },
  {
    key: "upsell",
    category: "purchase",
    name: m.at_upsell_name,
    about: m.at_upsell_about,
    trigger: "order_placed",
    steps: [
      {
        mail: [m.at_upsell_subject, m.at_upsell_title, m.at_upsell_text],
        wait: 14 * DAY,
        parts: ["products", "shop"],
        order: 1,
        unlessOrdered: true,
      },
    ],
  },
  {
    key: "win_back",
    category: "purchase",
    name: m.at_win_back_name,
    about: m.at_win_back_about,
    trigger: "order_placed",
    steps: [
      {
        mail: [m.at_win_back_subject, m.at_win_back_title, m.at_win_back_text],
        wait: 60 * DAY,
        parts: ["discount", "products"],
        unlessOrdered: true,
      },
    ],
  },
  {
    key: "vip",
    category: "appreciation",
    name: m.at_vip_name,
    about: m.at_vip_about,
    trigger: "group_joined",
    steps: [
      { mail: [m.at_vip_subject, m.at_vip_title, m.at_vip_text], wait: 0, parts: ["discount"] },
    ],
  },
  {
    key: "birthday",
    category: "appreciation",
    name: m.at_birthday_name,
    about: m.at_birthday_about,
    trigger: "birthday",
    steps: [
      {
        mail: [m.at_birthday_subject, m.at_birthday_title, m.at_birthday_text],
        wait: 0,
        parts: ["discount"],
      },
    ],
  },
]

/** The ready automations: names in the reader's language, messages in the shop's. */
export function automationTemplates(lang: string, shopLang: string): AutomationTemplate[] {
  const named = { locale: localeOf(lang) }
  const written = { locale: localeOf(shopLang) }
  const part = (kind: Part): MessageBlock[] => {
    if (kind === "discount")
      return [{ type: "discount", title: m.at_discount_title({}, written), text: "", code: "" }]
    if (kind === "products") return [{ type: "products", pick: { from: "bestsellers" }, count: 4 }]
    if (kind === "shop") return [{ type: "button", label: m.at_shop({}, written), url: "/" }]
    const [label, url] = kind === "cart" ? [m.at_to_cart, "/cart"] : [m.at_to_checkout, "/checkout"]
    return [{ type: "cart" }, { type: "button", label: label({}, written), url }]
  }
  return TEMPLATES.map(({ name, about, steps, ...template }) => ({
    ...template,
    name: name({}, named),
    about: about({}, named),
    messages: steps.map(({ mail: [subject, title, text], ...step }) => ({
      channel: "email",
      active: true,
      waitHours: step.wait,
      orderNumber: step.order ?? null,
      unlessOrdered: step.unlessOrdered ?? false,
      subject: subject({}, written),
      previewText: "",
      blocks: [
        { type: "text", html: `<h2>${title({}, written)}</h2><p>${text({}, written)}</p>` },
        ...step.parts.flatMap(part),
      ],
    })),
  }))
}
