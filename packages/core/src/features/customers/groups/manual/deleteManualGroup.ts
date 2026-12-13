import type { CustomerAdminCtx } from "../../types"
import { deleteGroupRecord } from "../shared/deleteGroupRecord"

/** Deletes a manual group only when no promotion, price list, tax rate or policy still points at it. */
export async function deleteManualGroup(
  ctx: CustomerAdminCtx,
  input: { groupPublicId: string },
): Promise<{ changed: boolean }> {
  return deleteGroupRecord(ctx, { ...input, kind: "manual" })
}
