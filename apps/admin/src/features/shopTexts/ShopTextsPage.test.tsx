import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

it("translates a menu label into the shop's other language", async () => {
  const item = { kind: "menu", text: "Products" }
  let translations = {}
  const api = mockApi({
    "admin.me": me(["settings:read", "settings:write"]),
    "admin.store.texts.list": () => ({ items: [{ ...item, translations }] }),
    "admin.store.texts.save": () => {
      translations = { tr: "Ürünler" }
      return { items: [{ ...item, translations }] }
    },
  })
  const user = userEvent.setup()
  renderApp("/settings/translations?embedded=1")

  await user.type(await screen.findByRole("textbox", { name: "Products, Turkish" }), "Ürünler")
  await user.click(screen.getByRole("button", { name: "Save" }))

  await waitFor(() =>
    expect(api.callsTo("admin.store.texts.save")[0]?.input).toEqual({
      lang: "tr",
      items: [{ text: "Products", translation: "Ürünler" }],
    }),
  )
  expect(await screen.findByDisplayValue("Ürünler")).toBeInTheDocument()
})
