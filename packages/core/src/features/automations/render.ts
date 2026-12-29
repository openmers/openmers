import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { tokens } from "@openmers/tokens"
import { escapeHtml } from "../../lib/html"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import type { Platform } from "../../platform"
import { pickedProducts, productsAbout, type ShopOf, type ShownProduct } from "./products"

const { light } = tokens.colors

/** Whom and what a message is written for. */
export type MessageScene = ShopOf & {
  shopName: string
  firstName: string
  trigger: string
  about: string | null
  /** Shows some products where the customer's own would stand. */
  sample?: boolean
}

export const DISCOUNT_PATH = (code: string) => `/discount/${encodeURIComponent(code)}`

/** Replaces the names a text may carry; one we do not know stays as written. */
export function fillNames(text: string, scene: Pick<MessageScene, "firstName" | "shopName">) {
  return text
    .replace(/\{\{\s*first_name\s*\}\}/g, () => scene.firstName)
    .replace(/\{\{\s*shop\s*\}\}/g, () => scene.shopName)
    .replace(/^\s*,\s*/, "")
}

const button = (label: string, url: string) =>
  `<p style="margin:24px 0;text-align:center"><a href="${escapeHtml(url)}" ` +
  `style="display:inline-block;padding:12px 24px;border-radius:8px;text-decoration:none;` +
  `background:${light.primary};color:${light["primary-foreground"]}">${escapeHtml(label)}</a></p>`

function productCell(product: ShownProduct): string {
  const picture = product.image
    ? `<img src="${escapeHtml(product.image)}" alt="" width="240" ` +
      `style="display:block;width:100%;max-width:240px;height:auto;margin:0 auto 8px;border:0;border-radius:8px">`
    : ""
  const price = product.price
    ? `<br><span style="color:${light["muted-foreground"]}">${escapeHtml(product.price)}</span>`
    : ""
  const quantity = (product.quantity ?? 1) > 1 ? ` &times; ${product.quantity}` : ""
  return (
    `<td width="50%" valign="top" style="padding:8px;text-align:center">` +
    `<a href="${escapeHtml(product.path)}" style="color:${light.foreground};text-decoration:none">` +
    `${picture}${escapeHtml(product.name)}${quantity}${price}</a></td>`
  )
}

/** Two products beside each other; mail programs only lay out tables reliably. */
function productGrid(products: readonly ShownProduct[]): string {
  if (products.length === 0) return ""
  const rows: string[] = []
  for (let at = 0; at < products.length; at += 2)
    rows.push(
      `<tr>${products
        .slice(at, at + 2)
        .map(productCell)
        .join("")}</tr>`,
    )
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join("")}</table>`
}

/** The message as HTML; the shop's layout and the unsubscribe line come around it. */
export async function renderBlocks(
  p: Pick<Platform, "batch" | "storage">,
  blocks: readonly MessageBlock[],
  scene: MessageScene,
  previewText = "",
): Promise<string> {
  const safe = { firstName: escapeHtml(scene.firstName), shopName: escapeHtml(scene.shopName) }
  const parts = await Promise.all(
    blocks.map(async (block): Promise<string> => {
      switch (block.type) {
        case "text":
          return fillNames(block.html, safe)
        case "image": {
          if (block.src === "") return ""
          const image =
            `<img src="${escapeHtml(block.src)}" alt="${escapeHtml(block.alt)}" ` +
            `style="display:block;width:100%;height:auto;margin:16px 0;border:0;border-radius:8px">`
          return block.url ? `<a href="${escapeHtml(block.url)}">${image}</a>` : image
        }
        case "button":
          return block.label ? button(block.label, block.url) : ""
        case "products":
          return productGrid(await pickedProducts(p, scene, block.pick, block.count))
        case "discount": {
          const write = { locale: localeOf(scene.lang) }
          return (
            `<div style="margin:16px 0;padding:24px;border-radius:8px;text-align:center;background:${light.muted}">` +
            `<p style="margin:0;font-size:20px;font-weight:600">${escapeHtml(block.title)}</p>` +
            (block.text ? `<p style="margin:8px 0 0">${escapeHtml(block.text)}</p>` : "") +
            (block.code
              ? `<p style="margin:8px 0 0">${escapeHtml(m.at_code({ code: block.code }, write))}</p>` +
                button(m.at_use_discount({}, write), DISCOUNT_PATH(block.code))
              : "") +
            `</div>`
          )
        }
        case "cart":
          return productGrid(
            scene.sample
              ? await pickedProducts(p, scene, { from: "bestsellers" }, 2)
              : await productsAbout(p, scene, scene.trigger, scene.about),
          )
        case "divider":
          return `<hr style="margin:24px 0;border:0;border-top:1px solid ${light.border}">`
      }
    }),
  )
  const teaser = previewText
    ? `<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(fillNames(previewText, scene))}</div>`
    : ""
  return teaser + parts.join("")
}
