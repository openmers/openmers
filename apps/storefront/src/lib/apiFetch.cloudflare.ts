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

/**
 * The visitor's own request, host and cookies included. The shop's address may be missing among the
 * channel's domains, so the channel this Worker serves goes along, as with the shop's own reads.
 */
export function forwardToApi(request: Request): Promise<Response> {
  const channel = process.env.OPENMERS_CHANNEL
  if (!channel || request.headers.has("x-openmers-channel")) return env.API.fetch(request)
  const named = new Request(request)
  named.headers.set("x-openmers-channel", channel)
  return env.API.fetch(named)
}
