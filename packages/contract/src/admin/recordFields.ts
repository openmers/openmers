import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { FIELD_ENTITIES } from "./fieldDefinitions"

// Values of the shop's own fields on records other than products and variants, which save theirs with
// the rest of the record. The server asks for the permission of the record itself.

const record = {
  entity: z.enum(FIELD_ENTITIES).exclude(["product", "variant"]),
  id: z.string().min(1).max(64),
}
const valuesSchema = z.record(z.string().max(40), z.unknown())

export const adminRecordFields = {
  get: adminProcedure("session")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "Read the custom field values of one collection, customer, order, company, page or post.",
      }),
    )
    .input(z.object(record))
    .output(z.object({ values: valuesSchema })),
  set: adminProcedure("session")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Write custom field values of one collection, customer, order, company, page or post; see fieldDefinitions_list for keys and types.",
      }),
    )
    .input(
      z.object({
        ...record,
        values: valuesSchema.describe("Only the given keys change; null empties one."),
      }),
    )
    .output(z.object({ values: valuesSchema })),
}
