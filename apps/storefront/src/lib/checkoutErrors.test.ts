import { RpcError } from "@openmers/contract/client"
import { expect, it } from "vitest"
import { mapError } from "./checkoutErrors"

it("names the part the API's schema refused", () => {
  const refused = (field: string) =>
    new RpcError("BAD_REQUEST", { data: { issues: [{ path: [field], message: "Invalid" }] } })
  expect(mapError(refused("email"), "address_invalid")).toBe("email_invalid")
  expect(mapError(refused("billing"), "address_invalid")).toBe("billing_invalid")
  expect(mapError(refused("shipping"), "address_invalid")).toBe("address_invalid")
  expect(mapError(new RpcError("BAD_REQUEST"), "address_invalid")).toBe("address_invalid")
})
