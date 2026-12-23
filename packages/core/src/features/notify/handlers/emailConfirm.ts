// `email.confirm_requested` consumer: signs the link here, so its token is never in the event itself.
// Without a signer or a shop address there is nothing to link to and no mail goes out.
import { sql } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { sqlStatement } from "../../../platform"
import type { EmailConfirmRequest, EmailConfirmSigner } from "../../emailConfirm"
import { toNotificationLang } from "../types"
import type { EmailConfirmData } from "../types/email_confirm"
import { type SiteUrls, shopLink } from "./links"
import { productNameSql } from "./productName"
import { buildNotifyStatements } from "./shared"

/** Storefront page whose button posts the token. */
export const EMAIL_CONFIRM_PATH = "/confirm-email"

export const createEmailConfirmHandler =
  (urls: SiteUrls, signer: EmailConfirmSigner | undefined): JobHandler =>
  async (job, ctx) => {
    const { kind, email, channelId, lang, textVersion, variantId } =
      job.payload as unknown as EmailConfirmRequest
    const p = ctx.platform
    const url = signer && (await shopLink(p, urls, channelId, EMAIL_CONFIRM_PATH))
    if (!url) return
    const confirmation = { kind, email, channelId, textVersion, issuedAt: ctx.now }
    url.searchParams.set("token", await signer.sign(confirmation))
    const [rows = []] = await p.batch([
      sqlStatement(sql`SELECT ${productNameSql(sql`${lang}`, sql`${channelId}`)} AS name
        FROM "product_variants" v WHERE v."id" = ${variantId ?? 0}`),
    ])
    const data: EmailConfirmData = {
      url: url.toString(),
      ...(rows[0] ? { productName: String(rows[0].name) } : {}),
    }
    const statements = await buildNotifyStatements(p, {
      now: ctx.now,
      sourcePublicId: job.publicId,
      type: "email_confirm",
      salesChannelId: channelId,
      lang: toNotificationLang(lang),
      recipient: email,
      data,
    })
    if (statements.length > 0) await p.atomic(statements)
  }
