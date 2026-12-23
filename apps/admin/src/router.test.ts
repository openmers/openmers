import { expect, it } from "vitest"
import { RpcError } from "./lib/api"
import { createQueryClient } from "./router"

it("asks again after a server failure but not after a refusal", async () => {
  const { retry } = createQueryClient().getDefaultOptions().queries ?? {}
  if (typeof retry !== "function") throw new Error("retry is not a function")

  expect(retry(0, new RpcError("APP_DISABLED", { status: 404 }))).toBe(false)
  expect(retry(0, new RpcError("INTERNAL", { status: 500 }))).toBe(true)
  expect(retry(0, new TypeError("Failed to fetch"))).toBe(true)
  expect(retry(1, new TypeError("Failed to fetch"))).toBe(false)
})
