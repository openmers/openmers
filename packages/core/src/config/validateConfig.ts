import { z } from "zod"
import type { EmailModule, SmsModule } from "../features/notify"
import type { PaymentHandlerDefinition } from "../features/payments"
import type { StoreConfig } from "./types"

const isZodSchema = (value: unknown): boolean =>
  typeof value === "object" &&
  value !== null &&
  "safeParse" in value &&
  typeof value.safeParse === "function"

const isPaymentModule = (value: unknown): boolean => {
  const module = value as Partial<PaymentHandlerDefinition> | null | undefined
  return (
    typeof module?.handler?.code === "string" && isZodSchema(module.args) && module.form != null
  )
}

/** E-mail and SMS modules have the same shape. */
const isSenderModule = (value: unknown): boolean => {
  const module = value as Partial<EmailModule> | null | undefined
  return typeof module?.env === "string" && typeof module.create === "function"
}

const customFieldDefinitions = z.record(z.string(), z.custom<z.ZodType>(isZodSchema))

const storeConfigSchema = z.strictObject({
  payments: z
    .array(z.custom<PaymentHandlerDefinition>(isPaymentModule, "not a payment module"))
    .refine(
      (modules) => new Set(modules.map((m) => m.handler.code)).size === modules.length,
      "two payment modules share a code",
    ),
  email: z.array(z.custom<EmailModule>(isSenderModule, "not an e-mail module")),
  sms: z.array(z.custom<SmsModule>(isSenderModule, "not an SMS module")),
  customFields: z.partialRecord(
    z.enum([
      "product",
      "variant",
      "collection",
      "customer",
      "company",
      "address",
      "order",
      "orderLine",
      "channel",
      "quote",
    ]),
    customFieldDefinitions,
  ),
  images: z.strictObject({
    widths: z
      .array(z.number().int().positive())
      .min(1)
      .refine(
        (widths) => widths.every((width, index) => index === 0 || width > (widths[index - 1] ?? 0)),
        "widths must be strictly ascending",
      ),
  }),
})

/** Invalid build-time config; `path` names the offending key (for example `images.widths.0`). */
export class StoreConfigError extends Error {
  constructor(
    readonly path: string,
    message: string,
  ) {
    super(message)
    this.name = "StoreConfigError"
  }
}

/**
 * Validates the merged config at startup. An invalid value throws instead of being ignored: a typo in
 * `store.config.ts` must fail the deploy, not silently change behaviour.
 */
export function validateConfig(config: unknown): StoreConfig {
  const result = storeConfigSchema.safeParse(config)
  if (result.success) return result.data

  const issue = result.error.issues[0]
  // `unrecognized_keys` reports the typo in `keys`, not in `path`.
  const keys = (issue as { keys?: unknown } | undefined)?.keys
  const unrecognized = Array.isArray(keys)
    ? keys.find((key): key is string => typeof key === "string")
    : undefined
  const path = unrecognized ?? (issue && issue.path.length > 0 ? issue.path.join(".") : "(root)")
  const detail = issue?.message ?? "invalid value"
  throw new StoreConfigError(path, `invalid store config at "${path}": ${detail}`)
}
