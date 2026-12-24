import { channelDay } from "../../../../lib/channelDay"
import { escapeHtml } from "../../../../lib/html"
import {
  ORDER_VARIABLES,
  type OrderValues,
  SHOP_VARIABLES,
  type ShopValues,
  type ShopVariableName,
} from "./names"

const VARIABLE = /\{\{\s*(\w+)\s*\}\}/g
const LINE_END = /(\n|<br\s*\/?>|<\/?(?:p|li|ul|ol|h[1-6]|table|tbody|tr|t[dh]|div)\b[^>]*>)/

const BLANKS: Record<"en" | "tr", Partial<Record<ShopVariableName, string>>> = {
  en: { address: "[address]", email: "[e-mail address]" },
  tr: { address: "[adres]", email: "[e-posta adresi]" },
}
const IN_THE_ORDER = { en: "(shown in your order)", tr: "(siparişinizde yazar)" }

export const textLang = (lang: string) => (lang.toLowerCase().startsWith("tr") ? "tr" : "en")
export const blank = (name: "address" | "email", lang: string) => BLANKS[textLang(lang)][name] ?? ""

/** A calendar day of the shop, written the way the language does. */
export function longDay(at: number, timeZone: string, lang: string): string {
  const day = new Date(`${channelDay(at, timeZone)}T00:00:00Z`)
  return new Intl.DateTimeFormat([lang, "en"], { dateStyle: "long", timeZone: "UTC" }).format(day)
}

export type FillInput = {
  lang: string
  shop: ShopValues
  /** Without an order its variables say that the order shows them. */
  order?: OrderValues
  /** Wraps every filled value; only for HTML. */
  mark?: (name: string, html: string) => string
}

const isOptional = (name: string) =>
  name in SHOP_VARIABLES && "optional" in SHOP_VARIABLES[name as ShopVariableName]

/** Leaves out the lines that speak of something the shop has not set, such as a phone number. */
function dropUnsetLines(body: string, shop: ShopValues): string {
  const parts = body.split(LINE_END)
  for (let i = 0; i < parts.length; i += 2) {
    const names = [...(parts[i] ?? "").matchAll(VARIABLE)].map((match) => match[1] ?? "")
    if (!names.some((name) => isOptional(name) && !shop[name as ShopVariableName])) continue
    parts[i] = ""
    if (/^(\n|<br)/.test(parts[i + 1] ?? "")) parts[i + 1] = ""
  }
  return parts.join("")
}

/** Fills the variables of a page body, which is HTML or Markdown; unknown names stay as written. */
export function fillVariables(body: string, { lang, shop, order, mark }: FillInput): string {
  if (!body.includes("{{")) return body
  const html = body.trimStart().startsWith("<")
  const values: Record<string, string | null> = { ...shop, ...order }
  return dropUnsetLines(body, shop).replace(VARIABLE, (written, name: string) => {
    if (!(name in SHOP_VARIABLES) && !(name in ORDER_VARIABLES)) return written
    const missing =
      name in SHOP_VARIABLES ? `[${name}]` : order ? "–" : IN_THE_ORDER[textLang(lang)]
    const value = values[name] || BLANKS[textLang(lang)][name as ShopVariableName] || missing
    if (!html) return value.replace(/\s*\n\s*/g, ", ")
    const safe = escapeHtml(value).replace(/\n/g, "<br>")
    return mark ? mark(name, safe) : safe
  })
}
