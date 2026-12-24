import type { ShopClient } from "./api"
import { formatPrice } from "./present"

type ReturnSettingsData = Awaited<ReturnType<ShopClient["returns"]["settings"]>>

export type ReturnSettingsModel = {
  canRequest: boolean
  description: string
  maxDays: number
  returnAddress: string
  fees?: { percent: number; shippingText: string | null } | null
  finalSale?: boolean
}

export function toReturnSettingsModel(
  settings: ReturnSettingsData,
  lang = "en",
): ReturnSettingsModel {
  const { fees } = settings
  return {
    canRequest: settings.customerCanRequest,
    description: settings.description,
    maxDays: settings.maxDays,
    returnAddress: settings.returnAddress,
    ...(fees
      ? {
          fees: {
            percent: fees.restockingPercent,
            shippingText:
              fees.shippingFee > 0 ? formatPrice(fees.shippingFee, fees.currency, lang) : null,
          },
        }
      : {}),
    ...(settings.finalSale ? { finalSale: true } : {}),
  }
}
