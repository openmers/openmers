import { channels } from "@openmers/db"
import { eq } from "drizzle-orm"
import { resolvePolicy } from "../../../../config/legal-policy"
import { loadStoreBrand } from "../../../settings"
import type { PageAdminCtx } from "../../types"
import { LEGAL_PAGE_ROLES, type LegalPageRole } from "../legalRoles"
import { EN } from "./en"
import { TR } from "./tr"

export type LegalTemplate = {
  key: string
  role: LegalPageRole
  lang: "en" | "tr"
  title: string
  bodyMd: string
}

const UNKNOWN = {
  en: { seller: "[company name]", address: "[address]", email: "[e-mail address]" },
  tr: { seller: "[şirket unvanı]", address: "[adres]", email: "[e-posta adresi]" },
}

/** Lines that only follow each other would run together in Markdown. */
const keepLines = (body: string) => body.replace(/([^\n])\n(?=\*\*)/g, "$1  \n")

/** Starting texts for every policy in both languages, with what the shop's settings already say. */
export async function legalTemplates(
  ctx: Pick<PageAdminCtx, "platform" | "channel">,
): Promise<LegalTemplate[]> {
  const { platform: p, channel } = ctx
  const [brand, policy, [names]] = await Promise.all([
    loadStoreBrand(p, channel.id),
    resolvePolicy(p.db, channel.id),
    p.db
      .select({ seller: channels.statementName })
      .from(channels)
      .where(eq(channels.id, channel.id))
      .limit(1),
  ])
  const known: Record<string, string | undefined> = {
    seller: names?.seller?.trim(),
    address: brand.address.replace(/\s*\n\s*/g, ", "),
    email: brand.contactEmail,
    days: String(policy.withdrawalWindowDays),
  }
  return (["tr", "en"] as const).flatMap((lang) =>
    LEGAL_PAGE_ROLES.map((role) => {
      const { title, bodyMd } = (lang === "tr" ? TR : EN)[role]
      const unknown: Record<string, string> = UNKNOWN[lang]
      const filled = bodyMd.replace(
        /\{\{(\w+)\}\}/g,
        (_, name: string) => known[name] || unknown[name] || "",
      )
      return { key: `${role}-${lang}`, role, lang, title, bodyMd: keepLines(filled) }
    }),
  )
}
