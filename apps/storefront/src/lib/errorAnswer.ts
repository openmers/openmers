import { RpcError } from "@openmers/contract/client"

/** The API knows no shop for this host: nothing can be rendered, not even the "not found" page. */
export const isUnknownShop = (error: unknown): boolean =>
  error instanceof RpcError && error.code === "CHANNEL_UNKNOWN"

const text = (body: string, status: number, headers?: Record<string, string>) =>
  new Response(body, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", ...headers },
  })

/** Plain answers for errors that would otherwise surface as "page not found" or a bare 500. */
export function errorAnswer(error: unknown): Response {
  if (isUnknownShop(error)) {
    // On Workers the admin has an address of its own; one Node process serves it beside the shop.
    const admin = `${process.env.OPENMERS_ADMIN_ORIGIN ?? ""}/admin/`
    return text(
      `There is no shop at this address yet. If this is your shop, open ${admin} to set it up.`,
      404,
      { "cache-control": "private, no-store" },
    )
  }
  if (error instanceof RpcError && error.code === "RATE_LIMITED") {
    return text("Too many requests, please try again in a minute.", 429, { "retry-after": "60" })
  }
  if (error instanceof RpcError && error.code === "NOT_FOUND") throw error
  // Rethrown, it would be shown as "page not found" with a 404, and search engines drop such a page.
  console.error("storefront page failed", error)
  return text("The shop is not available right now. Please try again in a moment.", 503, {
    "retry-after": "30",
    "cache-control": "private, no-store",
  })
}
