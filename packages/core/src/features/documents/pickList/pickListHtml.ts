import { type DocumentLang, labelsFor } from "../labels"
import { escapeHtml, shell } from "../render/helpers"
import type { Pick } from "./collectPicks"
import type { PickListField } from "./fields"

const small = (text: string) => `<div class="personalization">${escapeHtml(text)}</div>`

const CELLS: Record<PickListField, (pick: Pick) => string> = {
  shelf: (pick) => escapeHtml(pick.shelf),
  image: (pick) =>
    pick.image ? `<img src="${escapeHtml(pick.image)}" alt="" width="48" height="48">` : "",
  name: (pick) =>
    escapeHtml(pick.name) +
    pick.personalization.map(({ label, value }) => small(`${label}: ${value}`)).join("") +
    pick.contents
      .map(({ quantity, name, sku }) => small(`${quantity} × ${name} (${sku})`))
      .join(""),
  sku: (pick) => escapeHtml(pick.sku),
  quantity: (pick) => String(pick.quantity),
  orders: (pick) => pick.orders.map((number) => `#${escapeHtml(number)}`).join(", "),
  tags: (pick) => pick.tags.map(escapeHtml).join(", "),
}

/** One table over all orders, with the columns the shop chose and a box to tick. */
export function pickListHtml(input: {
  picks: readonly Pick[]
  fields: readonly PickListField[]
  channelName: string
  lang: DocumentLang
  date: string
}): string {
  const { picks, fields, channelName, lang, date } = input
  const l = labelsFor(lang)
  const titles: Record<PickListField, string> = {
    shelf: l.shelf,
    image: l.image,
    name: l.item,
    sku: l.sku,
    quantity: l.qty,
    orders: l.orders,
    tags: l.tags,
  }
  const cell = (tag: "th" | "td", field: PickListField, html: string) =>
    `<${tag}${field === "quantity" ? ' class="num"' : ""}>${html}</${tag}>`
  const head = fields.map((field) => cell("th", field, escapeHtml(titles[field]))).join("")
  const rows = picks
    .map(
      (pick) =>
        `<tr>${fields.map((field) => cell("td", field, CELLS[field](pick))).join("")}<td>☐</td></tr>`,
    )
    .join("")
  const body =
    `<header><div><div class="brand">${escapeHtml(channelName)}</div>` +
    `<h1>${escapeHtml(l.pickList)}</h1><div class="meta">${date}</div></div></header>` +
    (picks.length === 0
      ? `<p>${escapeHtml(l.nothingToPick)}</p>`
      : `<table><thead><tr>${head}<th></th></tr></thead><tbody>${rows}</tbody></table>`)
  return shell(lang, l.pickList, body)
}
