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
  city: z.string().nullable(),
  countryCode: z.string().nullable(),
  active: z.boolean(),
  pickupEnabled: z.boolean(),
  channelPriority: z.number().int().nullable(),
})

export const adminStockLocationsList = adminProcedure("stock:read")
  .meta(agentTool({ risk: "read", summary: "List stock locations (warehouses)." }))
  .input(z.object({}))
  .output(z.array(locationSchema))

/** Creates a warehouse; if `channelPriority` is given, also links it to `ctx.channel`. */
export const adminStockLocationsCreate = adminProcedure("stock:write")
  .meta(agentTool({ risk: "write", summary: "Create a stock location and optionally link it." }))
  .input(
    z.object({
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
      channelPriority: z.number().int().min(0).optional(),
    }),
  )
  .output(z.object({ ok: z.literal(true), publicId: z.string() }))

/** Renames an existing warehouse; `changed` is false when the name is already the same. */
export const adminStockLocationsRename = adminProcedure("stock:write")
  .meta(agentTool({ risk: "write", summary: "Rename a stock location (warehouse)." }))
  .input(z.object({ publicId: publicIdSchema, name: z.string().trim().min(1).max(200) }))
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
    rename: adminStockLocationsRename,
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
