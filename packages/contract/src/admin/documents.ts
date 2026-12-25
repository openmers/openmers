import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { adminDocumentTemplates } from "./documentTemplates"

/** Printable core documents; the official invoice is an e-invoice app concern. */
export const documentKindSchema = z.enum(["order_summary", "packing_slip", "delivery_note"])

/** The agreement as accepted at checkout; 404 for an order without one. */
export const adminDocumentsAgreement = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "The sales agreement the buyer accepted with this order, as HTML; never re-rendered.",
    }),
  )
  .input(z.object({ orderId: z.string().min(1).max(64) }))
  .output(z.object({ html: z.string(), filename: z.string() }))

export const adminDocumentsGet = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Render a printable order document (summary, packing slip or delivery note) as HTML.",
    }),
  )
  .input(z.object({ orderId: z.string().min(1).max(64), kind: documentKindSchema }))
  .output(
    z.object({ html: z.string(), filename: z.string(), version: z.number().int().positive() }),
  )

export const adminDocumentsBatch = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "Render selected orders' packing slips as one printable HTML document.",
    }),
  )
  .input(z.object({ orderIds: z.array(z.string().min(1).max(64)).min(1).max(50) }))
  .output(z.object({ html: z.string() }))

export const adminDocumentsReturnLabel = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "Render a printable return label (items, quantities, reason, status) as HTML.",
    }),
  )
  .input(z.object({ returnId: z.string().min(1).max(64) }))
  .output(z.object({ html: z.string(), filename: z.string() }))

export const adminDocumentsPickList = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Render one pick list for selected orders as HTML: what is still to be sent, by shelf, the same goods summed.",
    }),
  )
  .input(z.object({ orderIds: z.array(z.string().min(1).max(64)).min(1).max(50) }))
  .output(z.object({ html: z.string() }))

export const adminDocumentsOwn = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "Render a printed document the shop added, for one order, as HTML.",
    }),
  )
  .input(z.object({ orderId: z.string().min(1).max(64), id: z.string().min(1).max(64) }))
  .output(z.object({ html: z.string(), filename: z.string() }))

export const adminDocuments = {
  pickList: adminDocumentsPickList,
  own: adminDocumentsOwn,
  templates: adminDocumentTemplates,
  get: adminDocumentsGet,
  batch: adminDocumentsBatch,
  returnLabel: adminDocumentsReturnLabel,
  agreement: adminDocumentsAgreement,
}
