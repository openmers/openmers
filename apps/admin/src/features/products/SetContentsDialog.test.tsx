import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { ApiFail, mockApi } from "../../test/http"
import { renderWithQuery } from "../../test/renderWithQuery"
import { SetContentsDialog } from "./SetContentsDialog"

afterEach(() => vi.unstubAllGlobals())

it("adds a product, changes a quantity, shows a refusal and saves", async () => {
  let refuse = true
  const api = mockApi({
    "admin.orders.searchVariants": () => ({
      items: [
        {
          publicId: "var_mug",
          sku: "MUG",
          productName: "Mug",
          variantName: "",
          price: 100,
          currency: "TRY",
        },
      ],
    }),
    "admin.products.variants.setComponents": () => {
      if (refuse) throw new ApiFail("INVALID_INPUT", 400, "MUG is a set itself")
      return { ok: true, version: 2 }
    },
  })
  const variant = {
    publicId: "var_set",
    sku: "GIFT",
    components: [{ variantId: "var_tea", sku: "TEA", name: "Tea", quantity: 1 }],
  }
  renderWithQuery(<SetContentsDialog variant={variant as never} />)
  const user = userEvent.setup()
  await user.click(screen.getByRole("button", { name: "Set contents" }))
  await user.type(screen.getByLabelText("Search variants"), "mug")
  await user.click(await screen.findByRole("button", { name: "Mug · MUG" }))
  await user.clear(screen.getByLabelText("Quantity of TEA"))
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
  await user.type(screen.getByLabelText("Quantity of TEA"), "3")
  await user.click(screen.getByRole("button", { name: "Save" }))
  expect(await screen.findByText("MUG is a set itself.")).toBeInTheDocument()
  refuse = false
  await user.click(screen.getByRole("button", { name: "Save" }))
  await waitFor(() => expect(screen.queryByLabelText("Search variants")).not.toBeInTheDocument())
  expect(api.callsTo("admin.products.variants.setComponents")[1]?.input).toEqual({
    variantId: "var_set",
    components: [
      { variantId: "var_tea", quantity: 3 },
      { variantId: "var_mug", quantity: 1 },
    ],
  })
})
