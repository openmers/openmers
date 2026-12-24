import { m } from "../../paraglide/messages.js"

/** Types and pure mapping shared by the global search dialog and its unit test. */

type ProductItem = { publicId: string; name: string; slug: string }
type OrderItem = { id: string; number: string; state: string }
type CustomerItem = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
}
type CollectionItem = { publicId: string; name: string; slug: string }
type PageItem = { publicId: string; title: string; slug: string }

export type SearchResult =
  | {
      kind: "product"
      group: string
      id: string
      label: string
      detail: string
      productId: string
    }
  | {
      kind: "order"
      group: string
      id: string
      label: string
      detail: string
      orderId: string
    }
  | {
      kind: "customer"
      group: string
      id: string
      label: string
      detail: string
      customerId: string
    }
  | {
      kind: "collection"
      group: string
      id: string
      label: string
      detail: string
      collectionId: string
    }
  | {
      kind: "page"
      group: string
      id: string
      label: string
      detail: string
      pageId: string
    }

/** Maps the list responses to one ordered result list: products, orders, customers, collections, pages. */
export function mapSearchResults(input: {
  products?: readonly ProductItem[]
  orders?: readonly OrderItem[]
  customers?: readonly CustomerItem[]
  collections?: readonly CollectionItem[]
  pages?: readonly PageItem[]
}): SearchResult[] {
  const results: SearchResult[] = []
  for (const product of input.products ?? []) {
    results.push({
      kind: "product",
      group: m.products(),
      id: product.publicId,
      label: product.name,
      detail: product.slug,
      productId: product.publicId,
    })
  }
  for (const order of input.orders ?? []) {
    results.push({
      kind: "order",
      group: m.orders(),
      id: order.id,
      label: order.number,
      detail: order.state,
      orderId: order.id,
    })
  }
  for (const customer of input.customers ?? []) {
    const name = [customer.firstName, customer.lastName].filter(Boolean).join(" ")
    results.push({
      kind: "customer",
      group: m.customers(),
      id: customer.id,
      label: name || customer.email,
      detail: name ? customer.email : "",
      customerId: customer.id,
    })
  }
  for (const collection of input.collections ?? []) {
    results.push({
      kind: "collection",
      group: m.collections(),
      id: collection.publicId,
      label: collection.name,
      detail: collection.slug,
      collectionId: collection.publicId,
    })
  }
  for (const page of input.pages ?? []) {
    results.push({
      kind: "page",
      group: m.pages(),
      id: page.publicId,
      label: page.title,
      detail: page.slug,
      pageId: page.publicId,
    })
  }
  return results
}
