/** Server-side request to the API. The Cloudflare build swaps this module for `apiFetch.cloudflare.ts`. */
export const apiFetch: typeof fetch = (input, init) => fetch(input, init)

/** On Node one process serves the shop, the API and the admin, so no such request gets here. */
export const forwardToApi: ((request: Request) => Promise<Response>) | undefined = undefined
