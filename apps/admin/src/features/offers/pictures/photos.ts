import bottle from "../../../assets/products/bottle.webp"
import candle from "../../../assets/products/candle.webp"
import cap from "../../../assets/products/cap.webp"
import hoodie from "../../../assets/products/hoodie.webp"
import mug from "../../../assets/products/mug.webp"
import shirt from "../../../assets/products/shirt.webp"
import sneaker from "../../../assets/products/sneaker.webp"
import tote from "../../../assets/products/tote.webp"
import { m } from "../../../paraglide/messages.js"

/** Made-up products of the drawn shop; prices in minor units of its currency. */
export const PRODUCTS = {
  tote: { name: m.pic_tote(), src: tote, price: 2900 },
  shirt: { name: m.pic_shirt(), src: shirt, price: 1900 },
  hoodie: { name: m.pic_hoodie(), src: hoodie, price: 4900 },
  cap: { name: m.pic_cap(), src: cap, price: 1900 },
  sneaker: { name: m.pic_sneaker(), src: sneaker, price: 6900 },
  mug: { name: m.pic_mug(), src: mug, price: 1400 },
  bottle: { name: m.pic_bottle(), src: bottle, price: 2400 },
  candle: { name: m.pic_candle(), src: candle, price: 1800 },
}
export type Sample = keyof typeof PRODUCTS
