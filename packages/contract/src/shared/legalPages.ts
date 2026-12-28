import { z } from "zod"

// Legal page roles shared by the admin assignment form and the storefront link output. Keep this
// list in sync with `LEGAL_PAGE_ROLES` in `@openmers/core` (settings/pages feature).

export const legalPageRoles = [
  "terms",
  "privacy",
  "returns",
  "shipping",
  "distance-sales",
  "pre-information",
  "contact",
  "legal-notice",
] as const

/** Texts the shopper agrees to with one box at the checkout, in the order the box names them. */
export const checkoutLegalRoles: readonly string[] = [
  "privacy",
  "distance-sales",
  "pre-information",
]

export const legalPageRoleSchema = z.enum(legalPageRoles)

const publicId = z.string().trim().min(1).max(64)

/** Full role → page map; `null` means the role is not assigned. */
export const legalPagesMapSchema = z.object({
  terms: publicId.nullable(),
  privacy: publicId.nullable(),
  returns: publicId.nullable(),
  shipping: publicId.nullable(),
  "distance-sales": publicId.nullable(),
  "pre-information": publicId.nullable(),
  contact: publicId.nullable(),
  "legal-notice": publicId.nullable(),
})

/** Roles added after 0.1.2 may be left out by older clients; one left out keeps its page. */
export const legalPagesInputSchema = legalPagesMapSchema.partial({
  "pre-information": true,
  contact: true,
  "legal-notice": true,
})
