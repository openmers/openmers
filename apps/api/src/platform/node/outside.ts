import { lookup } from "node:dns/promises"
import { type Outside, readOutside } from "@openmers/core"
import { withPinnedAgent } from "./pinnedFetch"

/** Requests to other services from Node: the connection goes to an address that was checked. */
export const nodeOutside = (): Outside => ({
  resolve: async (hostname) =>
    (await lookup(hostname, { all: true })).map((entry) => entry.address),
  fetch: (url, init, addresses) => withPinnedAgent(url, init, addresses, readOutside),
})
