import type { ApiInitialContext } from "../rpc/base"

/** Hono variables: the request id is set in the outermost middleware, the channel context after it. */
export type AppEnv = {
  Variables: {
    requestId: string
    /** Code of the resolved channel; used for the rate limit bucket. */
    channel: string
    /** Client address the rate limit middleware resolved (socket-aware); for per-address buckets in routes. */
    client: string
    apiContext: ApiInitialContext
  }
}
