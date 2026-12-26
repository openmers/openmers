import { z } from "zod"
import { procedure } from "../shared/procedure"

// Orders of a company that wait for one of its approvers. `shop.checkout.requestApproval` puts the
// cart aside; `resume` makes it the caller's cart again, to pay it or to change it.

const id = z.string().min(1).max(64)
const okOutput = z.object({ ok: z.literal(true) })
export const approvalNote = z.string().trim().max(1000).optional()

const approvalItem = z.object({
  id: z.string(),
  version: z.number().int(),
  company: z.object({ id: z.string(), name: z.string() }),
  buyer: z.object({ name: z.string().nullable(), email: z.string() }),
  requestedAt: z.number().int(),
  note: z.string().nullable(),
  status: z.enum(["waiting", "approved", "rejected"]),
  /** What the approver wrote. */
  reason: z.string().nullable(),
  /** Gross amount in minor units, delivery included. */
  total: z.number().int(),
  currency: z.string(),
  lines: z.array(
    z.object({
      name: z.string(),
      sku: z.string(),
      quantity: z.number().int(),
      amount: z.number().int(),
    }),
  ),
  /** The session customer asked for it. */
  own: z.boolean(),
  /** The session customer may answer. */
  canDecide: z.boolean(),
})

export const shopCompanyApprovals = {
  /** The session customer's own orders set aside, and those they may answer; newest first, at most 50. */
  list: procedure.output(z.object({ items: z.array(approvalItem) })),
  /** `CONFLICT` when it was answered, changed or taken back meanwhile. */
  decide: procedure
    .input(
      z.object({
        id,
        version: z.number().int().min(0),
        approve: z.boolean(),
        reason: approvalNote,
      }),
    )
    .output(okOutput),
  /** Makes the order the caller's cart again; also takes back one that still waits. */
  resume: procedure.input(z.object({ id })).output(okOutput),
}
