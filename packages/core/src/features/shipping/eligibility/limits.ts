import { z } from "zod"
import type { Address } from "../../tax/types"
import type { ShippingMethod } from "../types"

/** `checker_code` of the built-in limits, e.g. for local delivery. */
export const LIMITS_CHECKER = "limits"

/** Exact codes, or the start of them followed by `*` ("341*"). */
export const postalCodesSchema = z
  .array(z.string().trim().min(1).max(20))
  .max(500)
  .refine((codes) => codes.every((code) => /^[^*]+\*?$/.test(code)), {
    message: "a postal code may only end in *",
  })

export const limitsArgs = z.object({
  /** Empty or absent is any. */
  postalCodes: postalCodesSchema.optional(),
  /** Least amount of the items after discounts, in the channel's default currency. */
  minOrder: z.number().int().min(0).optional(),
})

const bare = (code: string) => code.toUpperCase().replace(/[\s-]/g, "")

export function postalCodeMatches(codes: readonly string[], postalCode: string): boolean {
  const given = bare(postalCode)
  return codes.some((code) => {
    const wanted = bare(code)
    return wanted.endsWith("*") ? given.startsWith(wanted.slice(0, -1)) : given === wanted
  })
}

/** Whether the method's own limits let this cart through; a checker of an app never does (pure). */
export function withinLimits(
  method: Pick<ShippingMethod, "checkerCode" | "checkerArgs">,
  address: Address | null,
  subtotal: number,
): boolean {
  if (method.checkerCode === null) return true
  if (method.checkerCode !== LIMITS_CHECKER) return false
  const args = limitsArgs.safeParse(method.checkerArgs ?? {})
  if (!args.success || subtotal < (args.data.minOrder ?? 0)) return false
  const codes = args.data.postalCodes ?? []
  return codes.length === 0 || postalCodeMatches(codes, address?.postalCode ?? "")
}
