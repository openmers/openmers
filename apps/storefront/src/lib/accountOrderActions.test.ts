import { RpcError } from "@openmers/contract/client"
import { describe, expect, it, vi } from "vitest"
import { submitCancel, submitReorder, submitReturn } from "./accountOrderActions"
import type { ShopClient, ShopVisitor } from "./api"

const ACTION = "/account/orders/ord_1"
const SIGN_IN = "/account/sign-in"
const LINES = [{ id: "line_1", quantity: 2 }]
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

function visitor(): ShopVisitor {
  return { cookie: null, responseCookies: ["sid=abc; Path=/"] } as ShopVisitor
}

function fakeApi(fail?: unknown) {
  const call = vi.fn(async (): Promise<{ skipped: string[] }> => {
    if (fail) throw fail
    return { skipped: [] }
  })
  const api = {
    returns: { request: call },
    reorder: { apply: call },
    orders: { cancel: call },
  } as unknown as ShopClient
  return { api, call }
}

function returnForm(key?: string | File): FormData {
  const data = new FormData()
  data.set("kind", "other")
  data.set("quantity-line_1", "1")
  if (key !== undefined) data.set("idempotencyKey", key)
  return data
}

async function runReturn(fail?: unknown, form = returnForm()) {
  const { api, call } = fakeApi(fail)
  const headers: Record<string, string> = {}
  const response = await submitReturn(
    api,
    headers,
    visitor(),
    "ord_1",
    ACTION,
    SIGN_IN,
    LINES,
    form,
  )
  return { response, headers, call }
}

describe("submitReturn", () => {
  it("redirects with the requested status and copies cookies", async () => {
    const { response, call } = await runReturn()
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(`${ACTION}?status=return_requested`)
    expect(response.headers.get("set-cookie")).toBe("sid=abc; Path=/")
    expect(call).toHaveBeenCalledWith({
      orderId: "ord_1",
      lines: [{ orderLineId: "line_1", quantity: 1 }],
      kind: "other",
    })
  })

  it("sends an invalid form back without calling the API", async () => {
    const form = returnForm()
    form.set("kind", "bogus")
    const { response, call } = await runReturn(undefined, form)
    expect(response.headers.get("location")).toBe(`${ACTION}?error=invalid_kind`)
    expect(call).not.toHaveBeenCalled()
  })

  it("redirects an unauthenticated visitor to sign-in with cookies", async () => {
    const { response } = await runReturn(new RpcError("UNAUTHENTICATED"))
    expect(response.status).toBe(302)
    expect(response.headers.get("location")).toBe(SIGN_IN)
    expect(response.headers.get("set-cookie")).toBe("sid=abc; Path=/")
  })

  it.each([
    [new RpcError("WINDOW_CLOSED"), "window_closed"],
    [new RpcError("CUSTOMER_RETURNS_DISABLED"), "returns_disabled"],
    [new RpcError("CONFLICT"), "invalid_return"],
    [new RpcError("INTERNAL"), "request_failed"],
    [new Error("network"), "request_failed"],
  ])("maps %s to %s", async (error, code) => {
    const { response } = await runReturn(error)
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(`${ACTION}?error=${code}`)
  })

  it("keeps a trimmed idempotency key", async () => {
    const { headers } = await runReturn(undefined, returnForm("  key-1  "))
    expect(headers["Idempotency-Key"]).toBe("key-1")
  })

  it("accepts a key of exactly 128 characters", async () => {
    const key = "k".repeat(128)
    const { headers } = await runReturn(undefined, returnForm(key))
    expect(headers["Idempotency-Key"]).toBe(key)
  })

  it.each([
    ["missing", undefined],
    ["empty", "   "],
    ["over-long", "k".repeat(129)],
    ["a file", new File(["x"], "key.txt")],
  ])("falls back to a random key when it is %s", async (_label, key) => {
    const { response, headers } = await runReturn(undefined, returnForm(key))
    expect(response.status).toBe(303)
    expect(headers["Idempotency-Key"]).toMatch(UUID)
  })
})

describe("submitReorder", () => {
  const run = (fail?: unknown, skipped: string[] = []) => {
    const { api, call } = fakeApi(fail)
    call.mockImplementation(async () => {
      if (fail) throw fail
      return { skipped }
    })
    return submitReorder(api, visitor(), "ord_1", "/cart", ACTION, SIGN_IN)
  }

  it("redirects to the cart with the skipped count and cookies", async () => {
    const response = await run(undefined, ["a", "b"])
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe("/cart?reordered=1&skipped=2")
    expect(response.headers.get("set-cookie")).toBe("sid=abc; Path=/")
  })

  it("omits the skipped count when nothing was skipped", async () => {
    expect((await run()).headers.get("location")).toBe("/cart?reordered=1")
  })

  it("redirects an unauthenticated visitor to sign-in", async () => {
    const response = await run(new RpcError("UNAUTHENTICATED"))
    expect(response.status).toBe(302)
    expect(response.headers.get("location")).toBe(SIGN_IN)
  })

  it.each([new RpcError("CONFLICT"), new Error("boom")])(
    "reports %s as reorder_failed",
    async (e) => {
      const response = await run(e)
      expect(response.status).toBe(303)
      expect(response.headers.get("location")).toBe(`${ACTION}?error=reorder_failed`)
    },
  )
})

describe("submitCancel", () => {
  const run = (fail?: unknown) => {
    const { api } = fakeApi(fail)
    return submitCancel(api, visitor(), "ord_1", ACTION, SIGN_IN)
  }

  it("redirects with the cancelled status and cookies", async () => {
    const response = await run()
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(`${ACTION}?status=order_cancelled`)
    expect(response.headers.get("set-cookie")).toBe("sid=abc; Path=/")
  })

  it("redirects an unauthenticated visitor to sign-in", async () => {
    const response = await run(new RpcError("UNAUTHENTICATED"))
    expect(response.status).toBe(302)
    expect(response.headers.get("location")).toBe(SIGN_IN)
  })

  it.each([new RpcError("CONFLICT"), new Error("boom")])(
    "reports %s as cancel_failed",
    async (e) => {
      const response = await run(e)
      expect(response.headers.get("location")).toBe(`${ACTION}?error=cancel_failed`)
    },
  )
})
