import { writeGifts } from "@openmers/core"
import { type Context, type LoadCartOptions, type LoadedCart, loadCart } from "./load"

/** Writes the gifts a cart earned or lost, and reads it again; most carts have nothing to write. */
export async function syncGifts(
  context: Context,
  loaded: LoadedCart,
  opts: LoadCartOptions = {},
): Promise<LoadedCart> {
  if (!loaded.giftChanges) return loaded
  if (!(await writeGifts(context.ctx, loaded.data.cart, loaded.giftChanges))) return loaded
  return (await loadCart(context, loaded.data.cart.publicId, opts)) ?? loaded
}
