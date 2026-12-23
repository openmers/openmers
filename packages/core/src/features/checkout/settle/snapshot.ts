import type { SetPart } from "../../../lib/setParts"
import type { ShippingTotals, TotalsLine } from "../../cart"
import type { LegalPageVersions } from "../../pages"
import type { Adjustment, PromotionResult } from "../../promotions"
import type { StockLine } from "../../stock"
import { CheckoutError, type OrderAppField, type StoreCreditSnapshot } from "../types"

/** The parts of the reservation snapshot (`buildSnapshot`) settlement reads. */
export type SettleSnapshot = {
  currency: string
  customerId: number | null
  companyId: number | null
  lines: (TotalsLine & {
    variantPublicId?: string
    /** Absent on snapshots written before bundles reached checkout: the variant itself, factor read live. */
    baseVariantId?: number | null
    unitFactor?: number
    /** Components of a set at reservation time. */
    parts?: SetPart[] | null
    personalization: Record<string, unknown> | null
    /** Name of a draft order's item that is not in the catalog. */
    customName?: string
  })[]
  shipping: Omit<ShippingTotals, "options">
  promotions: PromotionResult[]
  adjustments: Adjustment[]
  totals: {
    subtotal: number
    discount: number
    net: number
    tax: number
    /** Absent without one. */
    tip?: number
    gross: number
  }
  addresses: {
    shipping: Record<string, unknown> | null
    billing: Record<string, unknown> | null
  }
  allocation: StockLine[]
  consents: Record<string, number>
  legalPolicyVersion: string | null
  /** Absent in reservations written before legal page roles; parsed as an empty mapping. */
  legalPages: LegalPageVersions
  /** Customer's optional checkout note; absent in older reservations. */
  customerNote: string | null
  /** Fields of the shop's own apps; absent on older snapshots. */
  appFields: OrderAppField[]
  /** Store credit applied to this reservation; absent on older snapshots. */
  storeCredit: StoreCreditSnapshot | null
  /** Shopper's language at reservation; absent on older snapshots (channel default applies). */
  lang: string | null
}

function parseStoreCredit(raw: unknown): StoreCreditSnapshot | null {
  if (!raw || typeof raw !== "object") return null
  const value = raw as { customerId?: unknown; amount?: unknown }
  if (
    !Number.isInteger(value.customerId) ||
    !Number.isInteger(value.amount) ||
    Number(value.customerId) <= 0 ||
    Number(value.amount) <= 0
  ) {
    return null
  }
  return { customerId: Number(value.customerId), amount: Number(value.amount) }
}

export function parseSnapshot(raw: unknown): SettleSnapshot {
  let value = raw
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw)
    } catch {
      throw new CheckoutError("INVALID_INPUT", "reservation snapshot is malformed JSON")
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new CheckoutError("INVALID_INPUT", "reservation snapshot must be a JSON object")
  }
  const s = value as Partial<SettleSnapshot>
  return {
    currency: String(s.currency),
    customerId: s.customerId ?? null,
    companyId: s.companyId ?? null,
    lines: s.lines ?? [],
    shipping: s.shipping ?? {
      needsShipping: false,
      methodId: null,
      amount: 0,
      discount: 0,
      net: 0,
      tax: 0,
      gross: 0,
    },
    promotions: s.promotions ?? [],
    adjustments: s.adjustments ?? [],
    totals: s.totals ?? { subtotal: 0, discount: 0, net: 0, tax: 0, gross: 0 },
    addresses: s.addresses ?? { shipping: null, billing: null },
    allocation: s.allocation ?? [],
    consents: s.consents ?? {},
    legalPolicyVersion: s.legalPolicyVersion ?? null,
    legalPages: s.legalPages ?? {},
    customerNote:
      typeof s.customerNote === "string" && s.customerNote.length > 0 ? s.customerNote : null,
    appFields: s.appFields ?? [],
    storeCredit: parseStoreCredit(s.storeCredit),
    lang: typeof s.lang === "string" && s.lang.length > 0 ? s.lang : null,
  }
}

/** What the order keeps of the buyer's legal approvals. */
export function orderLegalRecord(s: SettleSnapshot) {
  const { legalPolicyVersion, consents, legalPages } = s
  return { legalPolicyVersion, consents, legalPages }
}
