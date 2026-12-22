import type { z } from "zod"
import type { EmailModule, SmsModule } from "../features/notify"
import type { PaymentHandlerDefinition } from "../features/payments"

/** Entities that may carry custom fields (`04-genisletme/04-ozel-alanlar-ve-metadata.md` §1). */
export type CustomFieldEntity =
  | "product"
  | "variant"
  | "collection"
  | "customer"
  | "company"
  | "address"
  | "order"
  | "orderLine"
  | "channel"
  | "quote"

/** One entity's `field name -> Zod schema`; the write path validates with these schemas. */
export type CustomFieldDefinitions = Readonly<Record<string, z.ZodType>>

export type CustomFields = Readonly<Partial<Record<CustomFieldEntity, CustomFieldDefinitions>>>

export type StoreImages = {
  /** Width ladder generated on upload; replaces the default array, never appends to it. */
  readonly widths: readonly number[]
}

/**
 * Build-time configuration (`07-yapilandirma.md`): everything that needs code and therefore a deploy.
 * Runtime settings (store name, payment methods, ...) live in the `settings` table instead.
 */
export type StoreConfig = {
  /** Payment modules an admin can choose from, besides bank transfer and cash on delivery. */
  readonly payments: readonly PaymentHandlerDefinition[]
  /** E-mail modules this build can send with; the environment picks one. */
  readonly email: readonly EmailModule[]
  /** SMS modules this build can send with; the environment picks one. */
  readonly sms: readonly SmsModule[]
  readonly customFields: CustomFields
  readonly images: StoreImages
}

/** What a store's `store.config.ts` may write: every key is optional and overrides the defaults. */
export type StoreConfigInput = {
  readonly payments?: readonly PaymentHandlerDefinition[]
  readonly email?: readonly EmailModule[]
  readonly sms?: readonly SmsModule[]
  readonly customFields?: CustomFields
  readonly images?: {
    readonly widths?: readonly number[]
  }
}
