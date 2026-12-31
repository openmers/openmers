import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { checkoutReservations } from "./cart"
import { createdAt, publicId, updatedAt } from "./columns"
import { customers } from "./customers"
import { orders } from "./orders"

// 02-ticaret.md section 9, 0012. `promotion_usage.reservation_id` (0013) and `order_id` (0015) are
// forward FKs: SQLite does not check the FK target at CREATE (02 B7); no usage row before 0013.
// Active promotions per channel in memory; `promotion_channels` in 0017 (`commerce-links.ts`).

type Rules = { code: string; args: Record<string, unknown> }[]

export const promotions = sqliteTable(
  "promotions",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    name: text("name").notNull(),
    startsAt: integer("starts_at"),
    endsAt: integer("ends_at"),
    enabled: integer("enabled", { mode: "boolean" }).notNull(),
    priority: integer("priority").notNull(),
    couponCode: text("coupon_code"),
    // NULL = unlimited
    usageLimit: integer("usage_limit"),
    perCustomerLimit: integer("per_customer_limit"),
    // `used = used + 1 WHERE usage_limit IS NULL OR used < usage_limit`; does not touch version
    used: integer("used").notNull().default(0),
    conditions: text("conditions", { mode: "json" }).$type<Rules>().notNull(),
    actions: text("actions", { mode: "json" }).$type<Rules>().notNull(),
    stackable: integer("stackable", { mode: "boolean" }).notNull(),
    // kinds of discounts it goes together with ("product", "order", "shipping"); NULL = `stackable`
    combinesWith: text("combines_with", { mode: "json" }).$type<
      ("product" | "order" | "shipping")[]
    >(),
    // needs one of its `promotion_codes` (or `coupon_code`); stays set, so it never turns automatic
    uniqueCodes: integer("unique_codes", { mode: "boolean" }).notNull().default(false),
    // the shop's own labels, to find it again
    tags: text("tags", { mode: "json" }).$type<string[]>(),
    applyToContract: integer("apply_to_contract", { mode: "boolean" }).notNull().default(false),
    version: integer("version").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("promotions_public_id_uq").on(t.publicId),
    // a coupon code points to a single promotion store-wide
    uniqueIndex("promotions_coupon_code_uq")
      .on(t.couponCode)
      .where(sql`${t.couponCode} IS NOT NULL`),
    check("promotions_used_ck", sql`${t.used} >= 0`),
    check(
      "promotions_limits_ck",
      sql`(${t.usageLimit} IS NULL OR ${t.usageLimit} >= 0) AND (${t.perCustomerLimit} IS NULL OR ${t.perCustomerLimit} >= 0)`,
    ),
    check("promotions_conditions_ck", sql`json_type(${t.conditions}) = 'array'`),
    check("promotions_actions_ck", sql`json_type(${t.actions}) = 'array'`),
  ],
)

// one-time codes of a promotion; a code is spent while a `promotion_usage` row names it
export const promotionCodes = sqliteTable(
  "promotion_codes",
  {
    id: integer("id").primaryKey(),
    promotionId: integer("promotion_id")
      .notNull()
      .references(() => promotions.id),
    // upper-case, as carts compare it
    code: text("code").notNull(),
    // works until then; without it as long as the promotion does
    expiresAt: integer("expires_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("promotion_codes_code_uq").on(t.code),
    index("promotion_codes_promotion_idx").on(t.promotionId, t.id),
  ],
)

// written on reservation, deleted on release; no row for a 0 discount
export const promotionUsage = sqliteTable(
  "promotion_usage",
  {
    id: integer("id").primaryKey(),
    promotionId: integer("promotion_id")
      .notNull()
      .references(() => promotions.id),
    // if unknown, no per-customer limit is applied
    customerId: integer("customer_id").references(() => customers.id),
    // normalized buyer e-mail; the per-customer limit also counts by it, so guest uses are not free
    email: text("email"),
    reservationId: integer("reservation_id")
      .notNull()
      .references(() => checkoutReservations.id),
    codeId: integer("code_id").references(() => promotionCodes.id),
    // filled at settlement
    orderId: integer("order_id").references(() => orders.id),
    createdAt: createdAt(),
  },
  (t) => [
    index("promotion_usage_customer_idx").on(t.promotionId, t.customerId),
    index("promotion_usage_email_idx").on(t.promotionId, t.email),
    uniqueIndex("promotion_usage_code_uq").on(t.codeId).where(sql`${t.codeId} IS NOT NULL`),
    uniqueIndex("promotion_usage_reservation_uq").on(t.promotionId, t.reservationId),
  ],
)
