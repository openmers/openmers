import { describe, expect, it } from "vitest"
import { RpcError, unwrap } from "./apiRpcShared"

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })

async function failure(res: Response): Promise<RpcError> {
  const error = await unwrap(res).catch((caught: unknown) => caught)
  expect(error).toBeInstanceOf(RpcError)
  return error as RpcError
}

describe("unwrap", () => {
  it("returns the parsed body on success", async () => {
    await expect(unwrap(json({ id: "p_1" }, 200))).resolves.toEqual({ id: "p_1" })
  })

  it("carries code, message, data and status of an error body", async () => {
    const error = await failure(
      json({ code: "CONFLICT", message: "Stale version", data: { version: 3 } }, 409),
    )
    expect(error.code).toBe("CONFLICT")
    expect(error.message).toBe("Stale version")
    expect(error.data).toEqual({ version: 3 })
    expect(error.status).toBe(409)
  })

  it("falls back to INTERNAL for a non-JSON error body", async () => {
    const error = await failure(new Response("<html>Bad gateway</html>", { status: 502 }))
    expect(error.code).toBe("INTERNAL")
    expect(error.status).toBe(502)
  })

  it("falls back to INTERNAL when the code is missing", async () => {
    expect((await failure(json({ message: "boom" }, 500))).code).toBe("INTERNAL")
  })

  it("ignores a non-string message", async () => {
    const error = await failure(json({ code: "NOT_FOUND", message: 42 }, 404))
    expect(error.code).toBe("NOT_FOUND")
    expect(error.message).not.toBe("42")
  })

  it("resolves null for a successful non-JSON body", async () => {
    await expect(unwrap(new Response("ok", { status: 200 }))).resolves.toBeNull()
  })
})
