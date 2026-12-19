import type { ServerResponse } from "node:http"
import { afterEach, describe, expect, it, vi } from "vitest"
import { serverError } from "./staticFiles"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("serverError", () => {
  it("logs one structured line and answers 500", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})
    const res = { headersSent: false, writableEnded: false, writeHead: vi.fn(), end: vi.fn() }
    serverError(res as unknown as ServerResponse, new Error("disk gone"))
    expect(logged.mock.calls).toHaveLength(1)
    expect(logged.mock.calls[0]).toHaveLength(1)
    expect(JSON.parse(String(logged.mock.calls[0]?.[0]))).toMatchObject({
      level: "error",
      msg: "static site error",
    })
    expect(res.writeHead).toHaveBeenCalledWith(500, { "content-type": "text/plain; charset=utf-8" })
    expect(res.end).toHaveBeenCalledWith("Internal error")
  })
})
