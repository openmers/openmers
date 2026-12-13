import type { CustomerAdminCtx } from "../../types"
import { deleteGroupRecord } from "../shared/deleteGroupRecord"

/** Deletes a smart group only when no promotion, price list, tax rate or policy still points at it. */
export async function deleteSmartGroup(
  ctx: CustomerAdminCtx,
  input: { groupPublicId: string },
): Promise<{ changed: boolean }> {
  return deleteGroupRecord(ctx, { ...input, kind: "smart" })
}
