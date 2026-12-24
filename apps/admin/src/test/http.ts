import { vi } from "vitest"

/** Thrown from a handler to answer with an error body, as the API's RPC routes do. */
export class ApiFail {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly message = code,
    readonly data?: unknown,
  ) {}
}

type Handler = (input: unknown) => unknown
export type Call = {
  path: string
  url: string
  input: unknown
  credentials?: RequestCredentials
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

/** Asked by every record form; a test that needs fields answers it itself. */
const DEFAULTS: Record<string, Handler> = { "admin.fieldDefinitions.list": () => ({ items: [] }) }

/**
 * Replaces `fetch` at the HTTP boundary: `/rpc/admin/me` → `handlers["admin.me"]`, plain JSON in and
 * out like the Hono RPC routes. Unknown paths answer 404.
 */
export function mockApi(handlers: Record<string, Handler>) {
  const calls: Call[] = []
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://admin.test").pathname
      .replace(/^\/rpc\//, "")
      .replace(/\//g, ".")
    const input = typeof init?.body === "string" ? JSON.parse(init.body) : undefined
    calls.push({ path, url, input, credentials: init?.credentials })
    const handler = handlers[path] ?? DEFAULTS[path]
    if (!handler) return json({ ok: false, code: "NOT_FOUND" }, 404)
    try {
      const output = await handler(input)
      return json(output, 200)
    } catch (error) {
      if (!(error instanceof ApiFail)) throw error
      return json(
        {
          code: error.code,
          message: error.message,
          ...(error.data === undefined ? {} : { data: error.data }),
        },
        error.status,
      )
    }
  })
  vi.stubGlobal("fetch", fetchMock)
  return { calls, callsTo: (path: string) => calls.filter((call) => call.path === path) }
}

export const unauthenticated = () => {
  throw new ApiFail("UNAUTHENTICATED", 401)
}

/**
 * Signed-in admin. `globalPermissions` defaults to `permissions` (a global admin); pass a subset to
 * model an admin bound to some channels only.
 */
export function me(
  permissions: string[],
  globalPermissions: string[] = permissions,
  timezone = "UTC",
) {
  return () => ({
    admin: { id: "adm_1", name: "Ada", email: "ada@example.com", lang: null },
    permissions,
    globalPermissions,
    timezone,
    languages: ["en", "tr"],
    storefrontUrl: "http://shop.test",
  })
}
