import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { createdAt, publicId, updatedAt } from "./columns"
import { customers } from "./customers"

// 02-sirket-hesaplari sections 1-2: companies and their customer memberships. Tables are global
// (not channel-scoped); channel access is decided by the storefront and admin gates.

export const companyStatuses = ["pending", "approved", "suspended"] as const
export type CompanyStatus = (typeof companyStatuses)[number]

export const companyMemberRoles = ["admin", "buyer", "approver", "viewer"] as const
export type CompanyMemberRole = (typeof companyMemberRoles)[number]

export const companies = sqliteTable(
  "companies",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    name: text("name").notNull(),
    taxId: text("tax_id"),
    // Country-specific scheme (`TR` VKN/TCKN); the value drives format validation, never a lookup.
    taxIdType: text("tax_id_type"),
    status: text("status", { enum: companyStatuses }).notNull().default("pending"),
    paymentTermsDays: integer("payment_terms_days"),
    version: integer("version").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("companies_public_id_uq").on(t.publicId),
    index("companies_created_idx").on(t.createdAt),
    check("companies_status_ck", sql`${t.status} IN ('pending', 'approved', 'suspended')`),
    check(
      "companies_payment_terms_ck",
      sql`${t.paymentTermsDays} IS NULL OR (${t.paymentTermsDays} >= 0 AND ${t.paymentTermsDays} <= 3650)`,
    ),
  ],
)

export const companyMembers = sqliteTable(
  "company_members",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    role: text("role", { enum: companyMemberRoles }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("company_members_public_id_uq").on(t.publicId),
    // One customer appears at most once in a company.
    uniqueIndex("company_members_company_customer_uq").on(t.companyId, t.customerId),
    index("company_members_customer_idx").on(t.customerId),
    check("company_members_role_ck", sql`${t.role} IN ('admin', 'buyer', 'approver', 'viewer')`),
  ],
)
