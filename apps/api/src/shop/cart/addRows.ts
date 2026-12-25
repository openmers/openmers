import { RpcError } from "@openmers/contract"
import { type AddManyInput, addMany } from "@openmers/core"
import { type Context, maxQuantity, mutate } from "./mutate"

type Result = { sku: string; quantity: number; status: string; code?: string }

/** Adds many rows in one write, creating the cart when there is none; every row gets a result. */
export async function addRows(
  context: Context,
  client: string,
  input: Pick<AddManyInput, "rows" | "by" | "version">,
) {
  // Cookie-less requests get a fresh cart every time, so the per-cart key alone never trips.
  const ip = await context.platform.rateLimit(`quickOrder:ip:${client}`)
  if (!ip.ok) throw new RpcError("RATE_LIMITED", { message: "too many quick orders" })
  let results: Result[] = []
  const view = await mutate(
    context,
    async (cart) => {
      // One request writes up to 500 lines, so it gets its own per-cart budget on top of the IP one.
      const limit = await context.platform.rateLimit(`quickOrder:cart:${cart.data.cart.publicId}`)
      if (!limit.ok) throw new RpcError("RATE_LIMITED", { message: "too many quick orders" })
      const done = await addMany(context.ctx, {
        ...input,
        max: await maxQuantity(context),
        cartPublicId: cart.data.cart.publicId,
        channelId: context.ctx.channel.id,
      })
      // Shoppers must not learn that a sku exists in another channel.
      results = done.lines.map((line) =>
        line.status === "not_in_channel" ? { ...line, status: "not_found" } : line,
      )
    },
    true,
  )
  return { view, results }
}
