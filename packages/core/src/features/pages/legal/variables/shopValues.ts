import { channels } from "@openmers/db"
import { eq } from "drizzle-orm"
import { resolvePolicy } from "../../../../config/legal-policy"
import { type Locale, localeOf } from "../../../../lib/locale"
import { formatPrice } from "../../../../lib/money"
import { m } from "../../../../paraglide/messages.js"
import type { Platform } from "../../../../platform"
import { loadStoreBrand } from "../../../settings"
import type { ReturnRules } from "../../../settings/returnRules"
import { resolveReturnSettings } from "../../../settings/returnSettings"
import { deliveryCountries } from "../../../shipping/eligibility/countries"
import { loadShippingMethods } from "../../../shipping/queries/loadShippingMethods"
import { loadTaxConfig } from "../../../tax/queries/loadTaxConfig"
import { blank, longDay } from "./fill"
import type { ShopValues } from "./names"

function returnFees(rules: ReturnRules, currency: string, locale: Locale): string | null {
  const { restockingPercent: percent, shippingFee } = rules
  if (shippingFee === 0 && percent === 0) return null
  const t = { locale }
  const fees = [
    ...(percent > 0 ? [m.policy_fee_percent({ percent }, t)] : []),
    ...(shippingFee > 0
      ? [m.policy_fee_shipping({ fee: formatPrice(shippingFee, currency, locale) }, t)]
      : []),
  ]
  return m.policy_return_fees({ fees: new Intl.ListFormat(locale).format(fees) }, t)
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
  const locale = localeOf(lang)
  const shopName = channel?.name?.trim() || channel?.code || ""
  const email = brand.contactEmail || blank("email", lang)
  const countries = deliveryCountries(methods, channelId, tax.zones)
  const country = new Intl.DisplayNames([lang, "en"], { type: "region" })
  return {
    seller: brand.legalName || shopName,
    shop_name: shopName,
    address: brand.address.replace(/\s*\n\s*/g, ", ") || null,
    email: brand.contactEmail || null,
    phone: brand.phone || null,
    tax_id: brand.taxId || null,
    // A shorter window in the settings does not shorten the legal one.
    days: String(Math.max(returns.maxDays, policy.withdrawalWindowDays)),
    return_steps: (returns.customerCanRequest
      ? m.policy_return_steps_shop
      : m.policy_return_steps_write)({ email }, { locale }),
    return_fees: returnFees(returns.rules, channel?.currency ?? "USD", locale),
    shipping_countries:
      countries && countries.length > 0
        ? new Intl.ListFormat(lang, { type: "conjunction" }).format(
            countries.map((code) => country.of(code) ?? code),
          )
        : null,
    today: longDay(now, channel?.timezone ?? "UTC", lang),
  }
}
