import { maskEmail, maskPhone } from "@openmers/core"
import type { ApiContext } from "../rpc/base"

type Caller = Pick<ApiContext, "ctx">

/** Full customer e-mail and phone need `customers:read_pii`; without it answers carry masked ones. */
export const seesContacts = (rpc: Caller) => rpc.ctx.actor.permissions.has("customers:read_pii")

/** The row with its e-mail and phone masked when the caller may not read them. */
export function withContacts<T extends { email: string | null; phone?: string | null }>(
  rpc: Caller,
  row: T,
): T {
  if (seesContacts(rpc)) return row
  return {
    ...row,
    email: row.email && maskEmail(row.email),
    ...(row.phone ? { phone: maskPhone(row.phone) } : {}),
  }
}
