import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { cursorInputSchema, pageSchema } from "../shared/pagination"

const id = z.string().min(1).max(64)
const count = z.number().int().min(0).max(1_000_000_000)
const text = (max: number) => z.string().trim().max(max).nullish()
const ok = z.object({ ok: z.literal(true) })
const named = z.object({ id: z.string(), name: z.string() })
const ref = z.object({ id, version: z.number().int().min(0) })

const kindSchema = z.enum(["transfer", "purchase"])
const statusSchema = z.enum(["draft", "open", "closed", "cancelled"])

const details = {
  reference: text(200),
  note: text(1000),
  carrier: text(200),
  trackingNumber: text(200),
  expectedAt: z.number().int().min(0).nullish(),
}
const items = z
  .array(
    z.object({
      variantPublicId: id,
      quantity: count.min(1),
      unitCost: count.nullish(),
    }),
  )
  .min(1)
  .max(100)

const list = adminProcedure("stock:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List stock transfers between warehouses or purchase orders to suppliers.",
    }),
  )
  .input(cursorInputSchema.extend({ kind: kindSchema, status: statusSchema.optional() }))
  .output(
    pageSchema(
      z.object({
        id: z.string(),
        number: z.string(),
        status: statusSchema,
        from: z.string().nullable(),
        location: z.string(),
        reference: z.string().nullable(),
        expectedAt: z.number().int().nullable(),
        createdAt: z.number().int(),
        units: z.number().int(),
        done: z.number().int(),
      }),
    ),
  )

const get = adminProcedure("stock:read")
  .meta(agentTool({ risk: "read", summary: "Read one stock transfer or purchase order." }))
  .input(z.object({ id }))
  .output(
    z.object({
      id: z.string(),
      number: z.string(),
      kind: kindSchema,
      status: statusSchema,
      source: named.nullable(),
      supplier: named.nullable(),
      location: named,
      currency: z.string().nullable(),
      reference: z.string().nullable(),
      note: z.string().nullable(),
      carrier: z.string().nullable(),
      trackingNumber: z.string().nullable(),
      expectedAt: z.number().int().nullable(),
      sentAt: z.number().int().nullable(),
      finishedAt: z.number().int().nullable(),
      createdAt: z.number().int(),
      version: z.number().int(),
      items: z.array(
        z.object({
          variantId: z.string(),
          sku: z.string(),
          productName: z.string(),
          quantity: z.number().int(),
          received: z.number().int(),
          rejected: z.number().int(),
          unitCost: z.number().int().nullable(),
        }),
      ),
    }),
  )

const create = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Create a draft: a transfer (sourceLocationPublicId to locationPublicId) or a purchase order (supplierId, unit costs in minor units). No stock moves yet.",
    }),
  )
  .input(
    z
      .object({
        kind: kindSchema,
        sourceLocationPublicId: id.optional(),
        supplierId: id.nullish(),
        currency: z
          .string()
          .regex(/^[A-Z]{3}$/)
          .optional(),
        locationPublicId: id,
        ...details,
        items,
      })
      .refine((input) => (input.kind === "transfer") === Boolean(input.sourceLocationPublicId), {
        message: "a transfer needs a source location, a purchase order has none",
      }),
  )
  .output(ok.extend({ id: z.string() }))

const update = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Change a transfer or purchase order's note, reference, tracking or expected date; its lines only while it is a draft.",
    }),
  )
  .input(ref.extend({ ...details, items: items.optional() }))
  .output(ok)

const send = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Send a draft transfer (its units leave the source location) or mark a purchase order as ordered.",
    }),
  )
  .input(ref)
  .output(ok)

const receive = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Take arrived units of a transfer or purchase order into stock; rejected units are not stocked. Partial deliveries are fine.",
    }),
  )
  .input(
    ref.extend({
      items: z
        .array(z.object({ variantPublicId: id, received: count, rejected: count.optional() }))
        .min(1)
        .max(100),
    }),
  )
  .output(ok.extend({ status: statusSchema }))

const close = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary: "Finish an open transfer or purchase order although units are missing.",
    }),
  )
  .input(ref)
  .output(ok)

const cancel = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Cancel a transfer or purchase order; units of a transfer that did not arrive go back to the source.",
    }),
  )
  .input(ref)
  .output(ok)

/** `admin.stockOrders.*`: transfers between warehouses and purchase orders to suppliers. */
export const adminStockOrders = { list, get, create, update, send, receive, close, cancel }
