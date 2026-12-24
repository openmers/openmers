import { RpcError } from "@openmers/contract/client"
import { expect, it, vi } from "vitest"
import type { ShopClient } from "./api"
import { submitFindOrder } from "./findOrder"

const form = () => {
  const data = new FormData()
  data.set("number", " 1001 ")
  data.set("email", "jane@example.com")
  return data
}
const client = (sendLink: ReturnType<typeof vi.fn>) =>
  ({ orders: { sendLink } }) as unknown as ShopClient

it("asks for the link and clears the form", async () => {
  const sendLink = vi.fn().mockResolvedValue({ ok: true })
  const answer = await submitFindOrder(client(sendLink), form())
  expect(sendLink).toHaveBeenCalledWith({ number: "1001", email: "jane@example.com" })
  expect(answer).toMatchObject({ number: "", email: "", errorMessage: null })
})

it("keeps what was typed when the request is refused", async () => {
  const refused = (code: ConstructorParameters<typeof RpcError>[0]) =>
    submitFindOrder(client(vi.fn().mockRejectedValue(new RpcError(code))), form())
  expect(await refused("RATE_LIMITED")).toMatchObject({
    number: "1001",
    statusMessage: null,
    errorMessage: "Too many attempts. Please wait a moment and try again.",
  })
  expect((await refused("BAD_REQUEST")).errorMessage).toBe("Check the order number and e-mail.")
})
