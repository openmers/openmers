import { sql } from "drizzle-orm"
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import { createdAt, publicId, updatedAt } from "./columns"
import { customers } from "./customers"
import { priceLists } from "./pricing"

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
    // most the company may owe on orders paid later, in `credit_currency`; empty = no limit
    creditLimit: integer("credit_limit"),
    creditCurrency: text("credit_currency"),
    // an order of this gross amount or more waits for an approver, in `approval_currency`; empty = never
    approvalFrom: integer("approval_from"),
    approvalCurrency: text("approval_currency"),
    // Company price list; takes precedence over customer-group price lists in cart pricing.
    priceListId: integer("price_list_id").references(() => priceLists.id),
    version: integer("version").notNull().default(0),
    // values of the shop's own fields, by key (`field_definitions`)
    customFields: text("custom_fields", { mode: "json" }).$type<Record<string, unknown>>(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("companies_public_id_uq").on(t.publicId),
    index("companies_created_idx").on(t.createdAt),
    index("companies_price_list_idx").on(t.priceListId),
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

export const companyAddressTypes = ["shipping", "billing"] as const
export type CompanyAddressType = (typeof companyAddressTypes)[number]

// Shared company address book (02-sirket-hesaplari §1): open to every member, written by company admins.
// Address text can be personal data, so audits store ids and type only.
export const companyAddresses = sqliteTable(
  "company_addresses",
  {
    id: integer("id").primaryKey(),
    publicId: publicId(),
    companyId: integer("company_id")
      .notNull()
      .references(() => companies.id),
    type: text("type", { enum: companyAddressTypes }).notNull(),
    label: text("label"),
    contactName: text("contact_name"),
    addressLine1: text("address_line1").notNull(),
    addressLine2: text("address_line2"),
    city: text("city").notNull(),
    region: text("region"),
    district: text("district"),
    postalCode: text("postal_code"),
    // ISO 3166-1 alpha-2
    country: text("country").notNull(),
    phone: text("phone"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("company_addresses_public_id_uq").on(t.publicId),
    index("company_addresses_company_idx").on(t.companyId),
    check("company_addresses_type_ck", sql`${t.type} IN ('shipping', 'billing')`),
    check("company_addresses_country_ck", sql`length(${t.country}) = 2`),
  ],
)
