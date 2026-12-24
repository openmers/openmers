import type { ShopClient } from "./api"
import type { CartData } from "./cartView"
import type { ProductModel, VariantModel } from "./present"
import { priceValue } from "./structuredData"

// What pixels are told, in amounts people read (12.5, not 1250). A page names at most one event;
// `page_viewed` and `product_added_to_cart` come from the browser (`pixels.ts`).

export type EventItem = {
  id: string
  name: string
  variant?: string
  price: number | null
  quantity: number
}
export type ShopEvent =
  | { name: "product_viewed"; data: { currency: string; item: EventItem; vendor: string | null } }
  | { name: "collection_viewed"; data: { title: string } }
  | { name: "search_submitted"; data: { query: string; found?: boolean } }
  | {
      name: "cart_viewed" | "checkout_started" | "product_added_to_cart"
      data: { currency: string; total: number; items: EventItem[] }
    }
  | {
      name: "checkout_completed"
      data: { order: string; currency: string; total: number; items: EventItem[] }
    }

type OrderData = Awaited<ReturnType<ShopClient["orders"]["guest"]>>["order"]

const major = (minor: number, currency: string) => Number(priceValue(minor, currency))

export function productEvent(product: ProductModel, current: VariantModel | null): ShopEvent {
  const { currency, min } = product.price
  const price = current?.price ?? min
  return {
    name: "product_viewed",
    data: {
      currency,
      vendor: product.vendor ?? null,
      item: {
        id: current?.id ?? product.id ?? "",
        name: product.title,
        ...(current ? { variant: current.label } : {}),
        price: price == null ? null : major(price, currency),
        quantity: 1,
      },
    },
  }
}

export function cartEvent(cart: CartData, name: "cart_viewed" | "checkout_started"): ShopEvent {
  const { currency } = cart
  return {
    name,
    data: {
      currency,
      total: major(cart.totals.gross, currency),
      items: cart.lines.map((line) => ({
        id: line.variant,
        name: line.name,
        price: line.unitPrice === null ? null : major(line.unitPrice, currency),
        quantity: line.quantity,
      })),
    },
  }
}

export function orderEvent(order: OrderData): ShopEvent {
  const { currency } = order
  return {
    name: "checkout_completed",
    data: {
      order: order.number,
      currency,
      total: major(order.totalGross, currency),
      items: order.lines.map((line) => ({
        id: line.sku ?? line.id,
        name: line.name,
        price: major(line.unitPriceGross, currency),
        quantity: line.quantity,
      })),
    },
  }
}
