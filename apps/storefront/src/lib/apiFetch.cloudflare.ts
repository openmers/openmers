import { env, waitUntil } from "cloudflare:workers"
import { type EdgeReads, edgeReads } from "./edgeReads"

const { default: cache } = (globalThis as unknown as { caches: { default: EdgeReads["cache"] } })
  .caches

const read = edgeReads({
  cache,
  /**
   * Service binding to the API Worker: no public address, which two Workers on one account cannot
   * reach each other over.
   */
  fetchApi: (request) => env.API.fetch(request),
  waitUntil,
})

export const apiFetch: typeof fetch = (input, init) => read(new Request(input, init))
