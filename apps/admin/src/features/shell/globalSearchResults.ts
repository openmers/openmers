/** Types and pure mapping shared by the global search dialog and its unit test. */

type ProductItem = { publicId: string; name: string; slug: string }
type OrderItem = { id: string; number: string; state: string }
type CustomerItem = {
  id: string
  email: string
  firstName: string | null
  lastName: string | null
}

export type SearchResult =
  | {
      kind: "product"
      group: "Products"
      id: string
      label: string
      detail: string
      productId: string
    }
  | {
      kind: "order"
      group: "Orders"
      id: string
      label: string
      detail: string
      orderId: string
    }
  | {
      kind: "customer"
      group: "Customers"
      id: string
      label: string
      detail: string
      customerId: string
    }

/** Maps the three list responses to one ordered result list: products, orders, then customers. */
export function mapSearchResults(input: {
  products?: readonly ProductItem[]
  orders?: readonly OrderItem[]
  customers?: readonly CustomerItem[]
}): SearchResult[] {
  const results: SearchResult[] = []
  for (const product of input.products ?? []) {
    results.push({
      kind: "product",
      group: "Products",
      id: product.publicId,
      label: product.name,
      detail: product.slug,
      productId: product.publicId,
    })
  }
  for (const order of input.orders ?? []) {
    results.push({
      kind: "order",
      group: "Orders",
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
      group: "Customers",
      id: customer.id,
      label: name || customer.email,
      detail: name ? customer.email : "",
      customerId: customer.id,
    })
  }
  return results
}
