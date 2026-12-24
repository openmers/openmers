import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

it("opens with the keyboard, goes to a result and is empty the next time", async () => {
  mockApi({
    "admin.me": me(["products:read"]),
    "admin.products.list": () => ({
      items: [{ publicId: "prod_1", name: "Mug", slug: "mug", status: "active", updatedAt: 0 }],
      nextCursor: null,
    }),
  })
  const { router } = renderApp("/home")
  const user = userEvent.setup()
  await screen.findByRole("button", { name: "Open menu" })
  await user.keyboard("{Control>}k{/Control}")
  await user.type(await screen.findByRole("combobox", { name: /Search products/ }), "mug")
  await screen.findByRole("option", { name: /Mug/ })
  await user.keyboard("{Enter}")
  await waitFor(() => expect(router.state.location.pathname).toBe("/products/prod_1"))
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

  await user.keyboard("{Control>}k{/Control}")
  expect(await screen.findByRole("combobox", { name: /Search products/ })).toHaveValue("")
})
