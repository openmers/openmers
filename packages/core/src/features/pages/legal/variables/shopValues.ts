import { channels } from "@openmers/db"
import { eq } from "drizzle-orm"
import { resolvePolicy } from "../../../../config/legal-policy"
import { formatPrice } from "../../../../lib/money"
import type { Platform } from "../../../../platform"
import { loadStoreBrand } from "../../../settings"
import type { ReturnRules } from "../../../settings/returnRules"
import { resolveReturnSettings } from "../../../settings/returnSettings"
import { deliveryCountries } from "../../../shipping/eligibility/countries"
import { loadShippingMethods } from "../../../shipping/queries/loadShippingMethods"
import { loadTaxConfig } from "../../../tax/queries/loadTaxConfig"
import { blank, longDay, textLang } from "./fill"
import type { ShopValues } from "./names"

const LOCALE = { en: "en-US", tr: "tr-TR" }

function returnFees(rules: ReturnRules, currency: string, lang: "en" | "tr"): string | null {
  const { restockingPercent: percent, shippingFee } = rules
  const fee = shippingFee > 0 ? formatPrice(shippingFee, currency, LOCALE[lang]) : null
  if (!fee && percent === 0) return null
  const parts =
    lang === "tr"
      ? [percent > 0 && `ürün bedelinin %${percent}'i`, fee && `iade kargosu için ${fee}`]
      : [
          percent > 0 && `${percent}% of the price of the goods`,
          fee && `${fee} for return shipping`,
        ]
  const list = parts.filter(Boolean).join(lang === "tr" ? " ve " : " and ")
  return lang === "tr"
    ? `Yasal cayma hakkı dışındaki iadelerde ${list} kesilir.`
    : `For returns outside the legal right of withdrawal we keep ${list}.`
}

/** What the shop's settings say now, in the language of the text. */
export async function loadShopValues(
  p: Pick<Platform, "db" | "batch" | "storage">,
  channelId: number,
  lang: string,
  now: number,
): Promise<ShopValues> {
  const [brand, returns, policy, methods, tax, [channel]] = await Promise.all([
    loadStoreBrand(p, channelId),
    resolveReturnSettings(p.db, channelId),
    resolvePolicy(p.db, channelId),
    loadShippingMethods(p),
    loadTaxConfig(p),
    p.db
      .select({
        code: channels.code,
        name: channels.statementName,
        currency: channels.defaultCurrency,
        timezone: channels.timezone,
      })
      .from(channels)
      .where(eq(channels.id, channelId))
      .limit(1),
  ])
  const text = textLang(lang)
  const shopName = channel?.name?.trim() || channel?.code || ""
  const email = brand.contactEmail || blank("email", lang)
  const countries = deliveryCountries(methods, channelId, tax.zones)
  const country = new Intl.DisplayNames([lang, "en"], { type: "region" })
  const steps = {
    en: [`write to ${email}`, "use the return steps in the shop or "],
    tr: [`${email} adresine yazmak`, "sitedeki iade adımlarını kullanmak veya "],
  }[text]
  return {
    seller: brand.legalName || shopName,
    shop_name: shopName,
    address: brand.address.replace(/\s*\n\s*/g, ", ") || null,
    email: brand.contactEmail || null,
    phone: brand.phone || null,
    tax_id: brand.taxId || null,
    // A shorter window in the settings does not shorten the legal one.
    days: String(Math.max(returns.maxDays, policy.withdrawalWindowDays)),
    return_steps: `${returns.customerCanRequest ? steps[1] : ""}${steps[0]}`,
    return_fees: returnFees(returns.rules, channel?.currency ?? "USD", text),
    shipping_countries:
      countries && countries.length > 0
        ? new Intl.ListFormat(lang, { type: "conjunction" }).format(
            countries.map((code) => country.of(code) ?? code),
          )
        : null,
    today: longDay(now, channel?.timezone ?? "UTC", lang),
  }
}
