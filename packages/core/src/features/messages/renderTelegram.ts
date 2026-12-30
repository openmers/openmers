import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { escapeHtml } from "../../lib/html"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import type { Platform } from "../../platform"
import { type DeliveryOptions, decodeEntities, shopLink } from "../notify"
import { pickedProducts, productsAbout, type ShownProduct } from "./products"
import { DISCOUNT_PATH, fillNames, type MessageScene } from "./render"
import { fullLink } from "./renderText"

/** Characters a message on Telegram may have, without its tags. */
const TEXT_MAX = 4096

/** A message as the Bot API of Telegram takes it. */
export type TelegramMessage = {
  /** Only the few tags Telegram knows. */
  html: string
  /** How to get no more of them. */
  footer: string
  /** Address of the picture above the text. */
  image: string | null
  buttons: { label: string; url: string }[]
}

const TAGS: Record<string, string> = {
  strong: "b",
  b: "b",
  h1: "b",
  h2: "b",
  h3: "b",
  h4: "b",
  h5: "b",
  h6: "b",
  em: "i",
  i: "i",
  u: "u",
  s: "s",
  del: "s",
  code: "code",
  a: "a",
}
const LINE_END = /^(p|div|li|tr|h[1-6]|blockquote)$/

/** Text of the editor with Telegram's tags: every one closed, and nothing it would refuse. */
function telegramHtml(html: string, link: (raw: string) => string | null): string {
  let out = ""
  const open: string[] = []
  for (const [token] of html.matchAll(/<[^>]*>|[^<]+/g)) {
    if (!token.startsWith("<")) {
      out += escapeHtml(decodeEntities(token).replace(/\s+/g, " "))
      continue
    }
    const [, end, raw = ""] = /^<(\/?)\s*([a-z0-9]*)/i.exec(token) ?? []
    const name = raw.toLowerCase()
    const tag = TAGS[name]
    if (end) {
      // Closes what was opened inside of it too.
      if (tag && open.includes(tag)) {
        let last: string | undefined
        do {
          last = open.pop()
          out += `</${last}>`
        } while (last !== tag)
      }
      if (LINE_END.test(name)) out += "\n"
      if (/^(p|h[1-6])$/.test(name)) out += "\n"
    } else if (name === "br") out += "\n"
    else if (name === "li") out += "• "
    else if (tag && !open.includes(tag)) {
      const href = /\bhref="([^"]*)"/i.exec(token)?.[1]
      const url = tag === "a" ? link(decodeEntities(href ?? "")) : null
      if (tag === "a" && !url) continue
      open.push(tag)
      out += url ? `<a href="${escapeHtml(url)}">` : `<${tag}>`
    }
  }
  out += open
    .reverse()
    .map((tag) => `</${tag}>`)
    .join("")
  return out
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** The parts of a message for Telegram, in the customer's language. */
export async function renderTelegram(
  p: Pick<Platform, "db" | "batch" | "storage">,
  blocks: readonly MessageBlock[],
  scene: MessageScene,
  { urls = {}, campaign = "test" }: Pick<DeliveryOptions, "urls"> & { campaign?: string },
): Promise<TelegramMessage> {
  const origin = (await shopLink(p, urls, scene.channelId, "/"))?.origin ?? ""
  const write = { locale: localeOf(scene.lang) }
  const names = { firstName: escapeHtml(scene.firstName), shopName: escapeHtml(scene.shopName) }
  /** Reports tell campaigns apart by the name in the address. */
  const link = (raw: string): string | null => {
    const url = fullLink(raw, origin, "telegram")
    if (!url || !/^(https?|mailto|tel):$/.test(url.protocol)) return null
    if (url.origin === origin && !url.searchParams.has("utm_campaign"))
      url.searchParams.set("utm_campaign", campaign)
    return url.toString()
  }
  const anchor = (raw: string, label: string) => {
    const url = link(raw)
    return url ? `<a href="${escapeHtml(url)}">${escapeHtml(label)}</a>` : escapeHtml(label)
  }
  const list = (products: readonly ShownProduct[]) =>
    products
      .map(({ name, path, quantity = 1, price }) =>
        [
          `• ${anchor(path, name)}`,
          quantity > 1 ? ` × ${quantity}` : "",
          price ? `, ${escapeHtml(price)}` : "",
        ].join(""),
      )
      .join("\n")
  const buttons: TelegramMessage["buttons"] = []
  let image: string | null = null
  const parts: string[] = []
  for (const block of blocks) {
    if (block.type === "text") parts.push(telegramHtml(fillNames(block.html, names), link))
    if (block.type === "button" && block.label)
      buttons.push({ label: block.label, url: link(block.url) ?? block.url })
    if (block.type === "image") {
      if (block.src) image ??= fullLink(block.src, "")?.toString() ?? `${origin}${block.src}`
      if (block.url) parts.push(anchor(block.url, block.alt || block.url))
    }
    if (block.type === "products")
      parts.push(list(await pickedProducts(p, scene, block.pick, block.count)))
    if (block.type === "cart")
      parts.push(
        list(
          scene.sample
            ? await pickedProducts(p, scene, { from: "bestsellers" }, 2)
            : await productsAbout(p, scene, scene.trigger, scene.about),
        ),
      )
    if (block.type === "discount" && block.code)
      parts.push(
        [
          block.title && `<b>${escapeHtml(block.title)}</b>`,
          escapeHtml(block.text),
          // A press on the code copies it.
          m.at_code({ code: `<code>${escapeHtml(block.code)}</code>` }, write),
          anchor(DISCOUNT_PATH(block.code), m.at_use_discount({}, write)),
        ]
          .filter(Boolean)
          .join("\n"),
      )
  }
  const html = parts.filter(Boolean).join("\n\n")
  return { html, footer: m.tg_stop({}, write), image, buttons }
}

const bare = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, ""))

/** The text for the preview, where `*bold*` stands for what is bold. */
export const telegramLook = ({ html }: Pick<TelegramMessage, "html">) =>
  bare(html.replace(/<\/?b>/g, "*"))

/** What Telegram would refuse about a message, in words for the admin. */
export function telegramProblem({ html, footer, buttons }: TelegramMessage): string | null {
  const text = bare(html)
  if (text.trim() === "") return "a message on Telegram needs a text"
  if (`${text}\n\n${footer}`.length > TEXT_MAX)
    return "the text is too long for Telegram, which takes 4,096 characters"
  if (buttons.some(({ url }) => !/^https?:/i.test(url)))
    return "a button on Telegram has to lead to a web page"
  return null
}
