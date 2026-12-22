import { RpcError } from "@openmers/contract/client"
import { expect, it } from "vitest"
import { errorAnswer } from "./errorAnswer"

it("answers a missing shop and a rate limit in plain words and leaves other errors alone", async () => {
  const missing = errorAnswer(new RpcError("CHANNEL_UNKNOWN"))
  expect(missing.status).toBe(404)
  expect(await missing.text()).toContain("/admin")
  expect(errorAnswer(new RpcError("RATE_LIMITED")).headers.get("retry-after")).toBe("60")
  expect(() => errorAnswer(new RpcError("NOT_FOUND"))).toThrow()
  expect(() => errorAnswer(new Error("boom"))).toThrow("boom")
})
