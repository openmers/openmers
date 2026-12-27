import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../test/http"
import { renderWithQuery } from "../test/renderWithQuery"
import { RecordListField } from "./RecordListField"

afterEach(() => vi.unstubAllGlobals())

function Field({ start }: { start: string }) {
  const [value, setValue] = useState(start)
  return (
    <>
      <RecordListField
        id="products"
        label="Products"
        type="product"
        value={value}
        disabled={false}
        onChange={setValue}
      />
      <output>{value}</output>
    </>
  )
}

it("lists products with their pictures, picks one with the keys and removes it", async () => {
  mockApi({
    "admin.me": me(["products:read"]),
    "admin.products.list": () => ({
      items: [
        { publicId: "prd_1", name: "Mug", thumbnailUrl: "https://cdn.test/mug.jpg" },
        { publicId: "prd_2", name: "Tea", thumbnailUrl: null },
      ],
      nextCursor: null,
    }),
  })
  renderWithQuery(<Field start="" />)
  const user = userEvent.setup()
  await user.click(screen.getByLabelText("Products"))
  const mug = await screen.findByRole("option", { name: "Mug" })
  expect(mug.querySelector("img")).toHaveAttribute("src", "https://cdn.test/mug.jpg")
  await user.keyboard("{ArrowDown}{Enter}")
  expect(screen.getByRole("status")).toHaveTextContent("prd_2")
  await waitFor(() => expect(screen.queryByRole("option")).not.toBeInTheDocument())
  await user.click(screen.getByRole("button", { name: "Remove Tea" }))
  expect(screen.getByRole("status")).toBeEmptyDOMElement()
})

it("shows a stored product by name even when its pictures cannot be read", async () => {
  mockApi({
    "admin.me": me(["products:read"]),
    "admin.products.get": () => ({ translations: [{ lang: "en", name: "Mug", slug: "mug" }] }),
  })
  renderWithQuery(<Field start="prd_1" />)
  expect(await screen.findByText("Mug")).toBeInTheDocument()
})
