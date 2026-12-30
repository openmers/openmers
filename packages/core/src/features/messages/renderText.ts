import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import type { Platform } from "../../platform"
import { type DeliveryOptions, htmlToText, shopLink } from "../notify"
import { pickedProducts, productsAbout, type ShownProduct } from "./products"
import { DISCOUNT_PATH, fillNames, type MessageScene } from "./render"

/** What WhatsApp takes: characters of the text, of a button, and buttons with an address. */
const TEXT_MAX = 1024
const LABEL_MAX = 40
const BUTTONS_MAX = 2
/** Product names may take this much of the text. */
const NAMES_MAX = 300

/** A message as WhatsApp wants it: a fixed text that was approved, and what differs by customer. */
export type ChatMessage = {
  /** Language of the text: the shop's own. */
  lang: string
  /** `{{1}}` stands where the first of `values` goes. */
  body: string
  values: string[]
  /** How to get no more of them. */
  footer: string
  /** Address of the picture above the text. */
  image: string | null
  /** An address with `{{1}}` at its end takes `tail`. */
  buttons: { label: string; url: string; tail: string | null }[]
}

/** Full address of a link; one into the shop says where its visitor came from. */
export function fullLink(raw: string, origin: string, source = "whatsapp"): URL | null {
  const url = URL.canParse(raw, origin || undefined) ? new URL(raw, origin || undefined) : null
  if (url && url.origin === origin && !url.searchParams.has("utm_source"))
    url.searchParams.set("utm_source", source)
  return url
}

/** WhatsApp writes `*bold*`; headings become bold too. */
const plainText = (html: string, origin: string) =>
  htmlToText(
    html
      .replace(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi, "<p>*$1*</p>")
      .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
      .replace(/<li\b[^>]*>/gi, "<li>• ")
      .replace(/\bhref="([^"]*)"/gi, (_, href: string) => {
        const raw = href.replaceAll("&amp;", "&")
        return `href="${fullLink(raw, origin) ?? raw}"`
      }),
  )

/** The products in one line, as many as fit: a value of WhatsApp has no second one. */
function nameLine(products: readonly ShownProduct[]): string {
  let line = ""
  for (const { name, quantity = 1, price } of products) {
    const one = `${name}${quantity > 1 ? ` × ${quantity}` : ""}${price ? ` (${price})` : ""}`
    if (line && line.length + one.length > NAMES_MAX) break
    line += `${line && ", "}${one}`
  }
  return line.slice(0, NAMES_MAX)
}

/** The parts of a message for WhatsApp; the text is the same for everybody, so it can be approved. */
export async function renderChat(
  p: Pick<Platform, "db" | "batch" | "storage">,
  blocks: readonly MessageBlock[],
  customer: MessageScene,
  { urls = {}, campaign = "test" }: Pick<DeliveryOptions, "urls"> & { campaign?: string },
): Promise<ChatMessage> {
  const scene = { ...customer, lang: customer.defaultLang }
  const origin = (await shopLink(p, urls, scene.channelId, "/"))?.origin ?? ""
  const write = { locale: localeOf(scene.lang) }
  const values: string[] = []
  // An empty value is refused.
  const value = (text: string) => `{{${values.push(text.replace(/\s+/g, " ").trim() || "…")}}}`
  const buttons: ChatMessage["buttons"] = []
  let image: string | null = null
  const parts: string[] = []
  const list = (products: ShownProduct[]) =>
    parts.push(m.wa_products({ list: value(nameLine(products)) }, write))
  for (const block of blocks) {
    if (block.type === "text") {
      const html = block.html.replace(/\{\{\s*first_name\s*\}\}/g, () =>
        value(scene.firstName || m.wa_somebody({}, write)),
      )
      parts.push(plainText(fillNames(html, scene), origin))
    }
    if (block.type === "button" && block.label) {
      const url = fullLink(block.url, origin)
      // Reports tell campaigns apart by this name; the address up to it is what gets approved.
      const ours = url?.origin === origin && !url.hash && !url.searchParams.has("utm_campaign")
      buttons.push({
        label: block.label,
        url: ours ? `${url}&utm_campaign={{1}}` : (url?.toString() ?? block.url),
        tail: ours ? encodeURIComponent(campaign) : null,
      })
    }
    if (block.type === "image") {
      if (block.src) image ??= fullLink(block.src, "")?.toString() ?? `${origin}${block.src}`
      if (block.url) parts.push(String(fullLink(block.url, origin) ?? block.url))
    }
    if (block.type === "products") list(await pickedProducts(p, scene, block.pick, block.count))
    if (block.type === "cart")
      list(
        scene.sample
          ? await pickedProducts(p, scene, { from: "bestsellers" }, 1)
          : await productsAbout(p, scene, scene.trigger, scene.about),
      )
    if (block.type === "discount" && block.code)
      parts.push(
        [
          block.title && `*${block.title}*`,
          block.text,
          m.at_code({ code: block.code }, write),
          fullLink(DISCOUNT_PATH(block.code), origin),
        ]
          .filter(Boolean)
          .join("\n"),
      )
  }
  const body = parts
    .filter(Boolean)
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
  return { lang: scene.lang, body, values, footer: m.wa_stop({}, write), image, buttons }
}

/** The text as one customer reads it. */
export const chatText = ({ body, values }: Pick<ChatMessage, "body" | "values">) =>
  body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => values[Number(n) - 1] ?? "")

/** What WhatsApp would refuse about a message, in words for the admin. */
export function chatProblem(chat: ChatMessage): string | null {
  const { body, image, buttons } = chat
  if (body.trim() === "") return "a message on WhatsApp needs a text"
  if (chatText(chat).length > TEXT_MAX)
    return "the text is too long for WhatsApp, which takes 1,024 characters"
  // A dot or a star next to it is not enough for Meta: there has to be a word.
  if (/^[^\p{L}\p{N}{]*\{\{\d+\}\}|\{\{\d+\}\}[^\p{L}\p{N}]*$/u.test(body))
    return "a message on WhatsApp cannot start or end with the name of the customer"
  if (buttons.length > BUTTONS_MAX) return "a message on WhatsApp takes two buttons at most"
  if (buttons.some(({ label }) => label.length > LABEL_MAX))
    return "a button on WhatsApp takes 40 characters at most"
  if (buttons.some(({ url }) => !/^https?:/i.test(url)))
    return "a button on WhatsApp has to lead to a web page"
  if (image && !/\.(jpe?g|png)$/i.test(new URL(image, "https://x").pathname))
    return "WhatsApp takes only JPEG and PNG pictures"
  return null
}
