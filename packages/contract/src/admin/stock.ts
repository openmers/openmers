import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import {
  adminStockLevelsAdjust,
  adminStockLevelsCount,
  adminStockLevelsGet,
  adminStockLevelsHistory,
  adminStockLevelsImportCsv,
  adminStockLevelsList,
  adminStockLevelsSet,
  adminStockLevelsTransfer,
} from "./stockLevels"
import { adminStockOrders } from "./stockOrders"
import { adminSuppliers } from "./suppliers"

// Admin stock surface (roadmap 17): warehouse list/create, reading/adjusting variant stock.
// Reservation lives in checkout's `atomic()`; there is no endpoint here.

const publicIdSchema = z.string().min(1).max(64)
const text = z.string().trim().max(200).nullish()

const locationSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  addressLine1: z.string().nullable(),
  addressLine2: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  district: z.string().nullable(),
  postalCode: z.string().nullable(),
  countryCode: z.string().nullable(),
  active: z.boolean(),
  pickupEnabled: z.boolean(),
  /** Who packs here, told by mail about every order that leaves from it. */
  fulfillmentEmail: z.string().nullable(),
  channelPriority: z.number().int().nullable(),
})

export const adminStockLocationsList = adminProcedure("stock:read")
  .meta(agentTool({ risk: "read", summary: "List stock locations (warehouses)." }))
  .input(z.object({}))
  .output(z.array(locationSchema))

const locationInput = z.object({
  name: z.string().trim().min(1).max(200),
  addressLine1: text,
  addressLine2: text,
  city: text,
  region: text,
  district: text,
  postalCode: z.string().trim().max(20).nullish(),
  countryCode: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullish(),
  active: z.boolean().optional(),
  pickupEnabled: z.boolean().optional(),
  fulfillmentEmail: z.email().max(254).nullish(),
  channelPriority: z.number().int().min(0).optional(),
})

/** Creates a warehouse; if `channelPriority` is given, also links it to `ctx.channel`. */
export const adminStockLocationsCreate = adminProcedure("stock:write")
  .meta(agentTool({ risk: "write", summary: "Create a stock location and optionally link it." }))
  .input(locationInput)
  .output(z.object({ ok: z.literal(true), publicId: z.string() }))

/** Changes what is given of a warehouse; `changed` is false when all of it is the same already. */
export const adminStockLocationsUpdate = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Change a stock location: name, address, whether it is active or offers pickup, its priority in this channel (lower is used first) and the e-mail of the partner who packs there (gets every paid order that leaves from it).",
    }),
  )
  .input(z.object({ publicId: publicIdSchema, patch: locationInput.partial() }))
  .output(z.object({ ok: z.literal(true), changed: z.boolean() }))

/** Deletes an empty warehouse; 409 while it holds stock, serves pickup or is the only one. */
export const adminStockLocationsDelete = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary: "Delete a stock location (warehouse) that has no stock left.",
    }),
  )
  .input(z.object({ publicId: publicIdSchema }))
  .output(z.object({ ok: z.literal(true) }))

/** Per-channel stock settings; the low-stock threshold drives the storefront bucket. */
export const stockSettingsSchema = z.object({
  lowStockThreshold: z.number().int().min(0).max(10_000),
})

export const adminStockSettingsGet = adminProcedure("settings:read")
  .meta(agentTool({ risk: "read", summary: "Read the current channel's stock settings." }))
  .input(z.object({}))
  .output(stockSettingsSchema)

export const adminStockSettingsUpdate = adminProcedure("settings:write")
  .meta(agentTool({ risk: "write", summary: "Update the current channel's low-stock threshold." }))
  .input(stockSettingsSchema.partial())
  .output(stockSettingsSchema)

export const adminStock = {
  settings: { get: adminStockSettingsGet, update: adminStockSettingsUpdate },
  locations: {
    list: adminStockLocationsList,
    create: adminStockLocationsCreate,
    update: adminStockLocationsUpdate,
    delete: adminStockLocationsDelete,
  },
  levels: {
    list: adminStockLevelsList,
    get: adminStockLevelsGet,
    adjust: adminStockLevelsAdjust,
    transfer: adminStockLevelsTransfer,
    importCsv: adminStockLevelsImportCsv,
    set: adminStockLevelsSet,
    count: adminStockLevelsCount,
    history: adminStockLevelsHistory,
  },
}

/** The stock parts of the admin contract: levels and locations, orders to move goods, suppliers. */
export const stockContract = {
  stock: adminStock,
  stockOrders: adminStockOrders,
  suppliers: adminSuppliers,
}
