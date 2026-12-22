import { RpcError } from "@openmers/contract/client"
import { expect, it, vi } from "vitest"
import { errorAnswer } from "./errorAnswer"

it("answers a missing shop and a rate limit in plain words", async () => {
  const missing = errorAnswer(new RpcError("CHANNEL_UNKNOWN"))
  expect(missing.status).toBe(404)
  expect(await missing.text()).toContain("/admin")
  expect(errorAnswer(new RpcError("RATE_LIMITED")).headers.get("retry-after")).toBe("60")
  expect(() => errorAnswer(new RpcError("NOT_FOUND"))).toThrow()
})

it("answers a failure with 503, so it is not taken for a missing page", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  const answer = errorAnswer(new Error("boom"))
  expect(answer.status).toBe(503)
  expect(answer.headers.get("cache-control")).toContain("no-store")
  expect(log).toHaveBeenCalled()
  log.mockRestore()
})
