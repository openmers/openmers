import { formatLogLine, redactUrlQuery } from "@openmers/core"

/** Query parameters that carry a bearer value or personal data. */
const HIDDEN_PARAMS = ["token", "key", "secret", "code", "password", "email", "sig"]

/**
 * Wraps the API's fetch handler with one JSON line per request. The origin is dropped from the
 * address, and `requestId` is read from the response so it matches the `x-request-id` header.
 */
export function withRequestLog<Rest extends unknown[]>(
  fetch: (request: Request, ...rest: Rest) => Response | Promise<Response>,
  write: (line: string) => void,
  now: () => number = Date.now,
): (request: Request, ...rest: Rest) => Promise<Response> {
  return async (request, ...rest) => {
    const start = now()
    const response = await fetch(request, ...rest)
    const { pathname, search } = new URL(request.url)
    write(
      formatLogLine({
        level: "info",
        message: "request",
        now: start,
        fields: {
          requestId: response.headers.get("x-request-id"),
          method: request.method,
          url: redactUrlQuery(`${pathname}${search}`, HIDDEN_PARAMS),
          status: response.status,
          durationMs: now() - start,
        },
      }),
    )
    return response
  }
}
