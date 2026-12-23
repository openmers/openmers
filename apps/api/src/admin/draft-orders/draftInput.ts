import type { contract } from "@openmers/contract"
import { RpcError } from "@openmers/contract"
import type { DraftOrderInput } from "@openmers/core"
import { productVariants } from "@openmers/db"
import { inArray } from "drizzle-orm"
import type { z } from "zod"
import type { ApiContext } from "../../rpc/base"
import { channelAddressChecker } from "../../shop/cart/checkoutAddress"
import { assertOrderVariants, orderCustomer } from "../orders/createAccess"

export type DraftBody = z.infer<typeof contract.admin.draftOrders.create.inputSchema>

/** The request with checked access, addresses and internal ids. */
export async function draftInput(context: ApiContext, body: DraftBody): Promise<DraftOrderInput> {
  const { channel, platform } = context.ctx
  const customer = body.customer ? await orderCustomer(context, body.customer) : null
  const wanted = body.lines.flatMap((line) => (line.variant ? [line.variant] : []))
  if (wanted.length > 0) await assertOrderVariants(context, wanted)
  const rows =
    wanted.length === 0
      ? []
      : await platform.db
          .select({ id: productVariants.id, publicId: productVariants.publicId })
          .from(productVariants)
          .where(inArray(productVariants.publicId, wanted))
  const idOf = new Map(rows.map((row) => [row.publicId, row.id]))
  const check = await channelAddressChecker(platform.db, channel.id)
  const address = (value: DraftBody["shippingAddress"]) =>
    value ? check(value as Record<string, unknown>) : null
  const methods = (await context.commerce.get(context.now)).shippingMethods
  const method = body.shippingMethod
    ? methods.find((m) => m.publicId === body.shippingMethod && m.channelIds.includes(channel.id))
    : null
  if (method === undefined) {
    throw new RpcError("INVALID_INPUT", { message: "unknown shipping method" })
  }
  return {
    customerId: customer?.id ?? null,
    email: body.email || customer?.email || null,
    currency: channel.defaultCurrency,
    lines: body.lines.map((line) => ({
      variantId: line.variant ? (idOf.get(line.variant) ?? 0) : null,
      name: line.name,
      physical: line.physical,
      quantity: line.quantity,
      unitPrice: line.unitPrice ?? null,
    })),
    discount: body.discount ?? null,
    shippingMethodId: method?.id ?? null,
    // a fee belongs to a method
    shippingAmount: method ? (body.shippingAmount ?? null) : null,
    shippingAddress: address(body.shippingAddress),
    billingAddress: address(body.billingAddress),
    note: body.note?.trim() || null,
  }
}
