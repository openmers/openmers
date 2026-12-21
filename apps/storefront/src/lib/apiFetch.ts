/** Server-side request to the API. The Cloudflare build swaps this module for `apiFetch.cloudflare.ts`. */
export const apiFetch: typeof fetch = (input, init) => fetch(input, init)
