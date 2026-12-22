import { z } from "zod"

const optionalText = (max: number) => z.string().trim().max(max).nullish()

/**
 * Shared address field rules (11-musteriler §4): core only checks format (required fields, postal code
 * shape, E.164 phone, ISO alpha-2 country). Customer and company address books both build on this; the
 * country packs and tax id refinement stay in the customer feature.
 */
export const addressFields = z.object({
  label: optionalText(50),
  firstName: optionalText(100),
  lastName: optionalText(100),
  company: optionalText(200),
  addressLine1: z.string().trim().min(1).max(200),
  addressLine2: optionalText(200),
  city: z.string().trim().min(1).max(100),
  region: optionalText(100),
  district: optionalText(100),
  postalCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9][A-Za-z0-9 -]{1,10}[A-Za-z0-9]$/)
    .nullish(),
  // ISO 3166-1 alpha-2
  country: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/)
    .transform((c) => c.toUpperCase()),
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{6,14}$/)
    .nullish(),
  taxId: optionalText(50),
  taxIdType: optionalText(30),
  customFields: z.record(z.string(), z.unknown()).nullish(),
})

/** Address snapshot → plain lines to print; unknown or missing fields simply do not print. */
export function addressTextLines(
  address: Record<string, unknown> | null,
  /** Prints the country's name in this language instead of its code. */
  lang?: string,
): string[] {
  if (!address) return []
  const a = address
  const country =
    lang && typeof a.country === "string" && /^[A-Z]{2}$/.test(a.country)
      ? new Intl.DisplayNames([lang], { type: "region" }).of(a.country)
      : a.country
  return [
    [a.firstName, a.lastName].filter(Boolean).join(" "),
    a.company,
    a.addressLine1,
    a.addressLine2,
    a.district,
    [a.postalCode, a.city, a.region].filter(Boolean).join(" "),
    country,
    a.phone,
  ]
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter((line) => line.length > 0)
}
