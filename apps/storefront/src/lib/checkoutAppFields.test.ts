import { RpcError } from "@openmers/contract/client"
import { expect, it, vi } from "vitest"
import { runCheckoutAction } from "./checkout"
import { keepOrderForm } from "./checkoutAppFields"

const context = {
  checkoutPath: "/checkout",
  cartPath: "/cart",
  companyPath: "/account/company",
  headers: {},
}

function orderForm() {
  const form = new FormData()
  form.set("action", "place")
  form.set("paymentMethod", "cod")
  form.set("app:invoice.idNo", " 123 ")
  form.set("app:invoice.firm", "")
  return form
}

it("sends what the buyer filled in for an app and hands back its refusal", async () => {
  const refused = { field: "invoice.idNo", message: "Not valid" }
  const reserve = vi.fn().mockRejectedValue(new RpcError("INVALID_INPUT", { data: { refused } }))
  const result = await runCheckoutAction(orderForm(), { checkout: { reserve } } as never, context)
  expect(reserve).toHaveBeenCalledWith(
    expect.objectContaining({ appFields: { "invoice.idNo": "123" } }),
  )
  expect(result).toMatchObject({ kind: "error", code: "app_refused", refusal: refused })
  expect(keepOrderForm(orderForm()).appFields).toEqual({ "invoice.idNo": "123" })
})
