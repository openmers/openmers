import { admin } from "@openmers/contract"
import { expect, it } from "vitest"
import { agentTools, runTool } from "./registry"

const tools = agentTools(admin)

it("masks customers' e-mail and phone before they reach the model", async () => {
  const order = {
    number: "2026-000001",
    emailBouncedAt: null,
    buyer: { email: "ada@x.com", shippingAddress: { city: "İzmir", phone: "+905321112233" } },
  }
  const result = await runTool(tools, async () => order, "orders_get", '{"id":"ord_1"}')

  expect(JSON.parse(result.content).data).toEqual({
    ...order,
    buyer: { email: "a***@x.com", shippingAddress: { city: "İzmir", phone: "******33" } },
  })
})

it("leaves the store's own contact details readable", async () => {
  const result = await runTool(
    tools,
    async () => ({ contactEmail: "info@shop.com" }),
    "store_settings_get",
    "{}",
  )
  expect(result.content).toContain("info@shop.com")
})
