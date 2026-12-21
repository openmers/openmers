import { env } from "cloudflare:workers"

/**
 * Service binding to the API Worker: no network hop, and two Workers on one account cannot reach each
 * other over their public address.
 */
export const apiFetch: typeof fetch = (input, init) => env.API.fetch(new Request(input, init))
