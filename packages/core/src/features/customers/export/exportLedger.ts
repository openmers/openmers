import {
  companies,
  companyMembers,
  giftCards,
  orders,
  promotions,
  promotionUsage,
  storeCreditEntries,
} from "@openmers/db"
import { desc, eq, or } from "drizzle-orm"
import type { Platform } from "../../../platform"

/** Row caps of the account-wide sections; a capped section is named in `truncated`. */
export const LEDGER_EXPORT_LIMITS = {
  storeCredit: 1000,
  giftCards: 500,
  couponUsage: 500,
  companies: 100,
} as const

type Db = Platform["db"]

/**
 * Money and membership sections of the personal data copy. Not channel-filtered: the rows belong
 * to the person, not to one storefront. Gift card codes (hash) and created-by admin ids stay out.
 */
export function exportLedgerSections(db: Db, customerId: number, email: string) {
  return Promise.all([
    db
      .select({
        id: storeCreditEntries.publicId,
        amount: storeCreditEntries.amount,
        currency: storeCreditEntries.currency,
        reason: storeCreditEntries.reason,
        orderNumber: orders.number,
        createdAt: storeCreditEntries.createdAt,
      })
      .from(storeCreditEntries)
      .leftJoin(orders, eq(orders.id, storeCreditEntries.orderId))
      .where(eq(storeCreditEntries.customerId, customerId))
      .orderBy(desc(storeCreditEntries.createdAt), desc(storeCreditEntries.id))
      .limit(LEDGER_EXPORT_LIMITS.storeCredit + 1),
    db
      .select({
        id: giftCards.publicId,
        codeLast4: giftCards.codeLast4,
        amount: giftCards.amount,
        currency: giftCards.currency,
        redeemedAt: giftCards.redeemedAt,
      })
      .from(giftCards)
      .where(eq(giftCards.redeemedByCustomerId, customerId))
      .orderBy(desc(giftCards.redeemedAt), desc(giftCards.id))
      .limit(LEDGER_EXPORT_LIMITS.giftCards + 1),
    db
      .select({
        promotion: promotions.name,
        couponCode: promotions.couponCode,
        orderNumber: orders.number,
        createdAt: promotionUsage.createdAt,
      })
      .from(promotionUsage)
      .innerJoin(promotions, eq(promotions.id, promotionUsage.promotionId))
      .leftJoin(orders, eq(orders.id, promotionUsage.orderId))
      // Guest uses are recorded by normalized e-mail only.
      .where(
        or(
          eq(promotionUsage.customerId, customerId),
          eq(promotionUsage.email, email.trim().toLowerCase()),
        ),
      )
      .orderBy(desc(promotionUsage.createdAt), desc(promotionUsage.id))
      .limit(LEDGER_EXPORT_LIMITS.couponUsage + 1),
    db
      .select({
        id: companyMembers.publicId,
        companyId: companies.publicId,
        companyName: companies.name,
        taxId: companies.taxId,
        role: companyMembers.role,
        createdAt: companyMembers.createdAt,
      })
      .from(companyMembers)
      .innerJoin(companies, eq(companies.id, companyMembers.companyId))
      .where(eq(companyMembers.customerId, customerId))
      .orderBy(desc(companyMembers.createdAt), desc(companyMembers.id))
      .limit(LEDGER_EXPORT_LIMITS.companies + 1),
  ])
}
