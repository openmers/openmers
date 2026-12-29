import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import type { Platform } from "../../platform"
import { type DeliveryOptions, htmlToText, shopLink } from "../notify"
import { pickedProducts, productsAbout, type ShownProduct } from "./products"
import { DISCOUNT_PATH, fillNames, type MessageScene } from "./render"

/** WhatsApp takes this much below a picture, and this much without one. */
const CAPTION_MAX = 1024
const TEXT_MAX = 4096

export type ChatMessage = {
  text: string
  /** Address of the picture above the text. */
  image: string | null
}

type Links = {
  /** Address of the shop, such as `https://shop.example`; empty while it has none. */
  origin: string
  /** Name in the links to the shop. */
  campaign?: string
}

/** Full address of a link; one into the shop says where its visitor came from. */
function fullLink(raw: string, { origin, campaign }: Links): string {
  const url = URL.canParse(raw, origin) ? new URL(raw, origin) : null
  if (!url) return raw
  if (campaign && url.origin === origin && !url.searchParams.has("utm_source")) {
    url.searchParams.set("utm_source", "whatsapp")
    url.searchParams.set("utm_campaign", campaign)
  }
  return url.toString()
}

/** WhatsApp writes `*bold*`; headings become bold too. */
const plainText = (html: string, links: Links) =>
  htmlToText(
    html
      .replace(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/gi, "<p>*$1*</p>")
      .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
      .replace(/<li\b[^>]*>/gi, "<li>• ")
      .replace(
        /\bhref="([^"]*)"/gi,
        (_, href: string) => `href="${fullLink(href.replaceAll("&amp;", "&"), links)}"`,
      ),
  )

const productLine = (links: Links) => (product: ShownProduct) => {
  const quantity = (product.quantity ?? 1) > 1 ? ` × ${product.quantity}` : ""
  const price = product.price ? `\n${product.price}` : ""
  return `*${product.name}*${quantity}${price}\n${fullLink(product.path, links)}`
}

/** The same parts as an e-mail shows, as one chat message with at most one picture. */
export async function renderChat(
  p: Pick<Platform, "db" | "batch" | "storage">,
  blocks: readonly MessageBlock[],
  scene: MessageScene,
  { urls = {}, campaign }: Pick<DeliveryOptions, "urls"> & { campaign?: string },
): Promise<ChatMessage> {
  const origin = (await shopLink(p, urls, scene.channelId, "/"))?.origin ?? ""
  const links = { origin, campaign }
  const write = { locale: localeOf(scene.lang) }
  let image: string | null = null
  const withProducts = (products: ShownProduct[]) => {
    image ??= products.find((product) => product.image)?.image ?? null
    return products.map(productLine(links)).join("\n\n")
  }
  const parts: string[] = []
  for (const block of blocks) {
    if (block.type === "text") parts.push(plainText(fillNames(block.html, scene), links))
    if (block.type === "button" && block.label)
      parts.push(`${block.label}: ${fullLink(block.url, links)}`)
    if (block.type === "image") {
      if (block.src) image ??= block.src
      if (block.url) parts.push(fullLink(block.url, links))
    }
    if (block.type === "products")
      parts.push(withProducts(await pickedProducts(p, scene, block.pick, block.count)))
    if (block.type === "cart")
      parts.push(
        withProducts(
          scene.sample
            ? await pickedProducts(p, scene, { from: "bestsellers" }, 1)
            : await productsAbout(p, scene, scene.trigger, scene.about),
        ),
      )
    if (block.type === "discount" && block.code)
      parts.push(
        [
          block.title && `*${block.title}*`,
          block.text,
          m.at_code({ code: block.code }, write),
          fullLink(DISCOUNT_PATH(block.code), links),
        ]
          .filter(Boolean)
          .join("\n"),
      )
  }
  const body = parts.filter(Boolean).join("\n\n")
  const stop = m.wa_stop({}, write)
  const text = `${body.slice(0, TEXT_MAX - stop.length - 2)}\n\n${stop}`
  return {
    text,
    image: image !== null && text.length <= CAPTION_MAX ? fullLink(image, { origin }) : null,
  }
}
