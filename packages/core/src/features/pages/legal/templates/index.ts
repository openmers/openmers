import MarkdownIt from "markdown-it"
import type { PageAdminCtx } from "../../types"
import { LEGAL_PAGE_ROLES, type LegalPageRole } from "../legalRoles"
import { fillVariables, textLang } from "../variables/fill"
import { loadShopValues } from "../variables/shopValues"
import { EN } from "./en"
import { TR } from "./tr"

export type LegalTemplate = {
  key: string
  role: LegalPageRole
  lang: "en" | "tr"
  title: string
  /** Markdown with `{{variables}}` that are filled whenever the page is read. */
  bodyMd: string
  /** HTML as customers read it now; every filled value stands in an element with `data-variable`. */
  previewHtml: string
}

const md = new MarkdownIt({ html: false, linkify: false })

/** Lines that only follow each other would run together in Markdown. */
const keepLines = (body: string) => body.replace(/([^\n])\n(?=\*\*)/g, "$1  \n")

/** The starting text of a policy; a language we have no text for gets the English one. */
export function policyTemplate(role: LegalPageRole, lang: string) {
  const { title, bodyMd } = (textLang(lang) === "tr" ? TR : EN)[role]
  return { title, bodyMd: keepLines(bodyMd) }
}

const mark = (name: string, html: string) =>
  `<span data-variable="${name}" role="button" tabindex="0">${html}</span>`

/** Starting texts for every policy in both languages. */
export async function legalTemplates(
  ctx: Pick<PageAdminCtx, "platform" | "channel" | "now">,
): Promise<LegalTemplate[]> {
  const texts = (["tr", "en"] as const).map(async (lang) => {
    const shop = await loadShopValues(ctx.platform, ctx.channel.id, lang, ctx.now)
    return LEGAL_PAGE_ROLES.map((role) => {
      const text = policyTemplate(role, lang)
      const previewHtml = fillVariables(md.render(text.bodyMd), { lang, shop, mark })
      return { key: `${role}-${lang}`, role, lang, ...text, previewHtml }
    })
  })
  return (await Promise.all(texts)).flat()
}
