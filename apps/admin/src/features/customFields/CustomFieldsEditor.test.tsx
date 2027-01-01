import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { CustomFieldsEditor } from "./CustomFieldsEditor"
import type { FieldValues } from "./fieldTypes"

afterEach(() => vi.unstubAllGlobals())

const field = (key: string, type: string, extra: Record<string, unknown> = {}) => ({
  id: `fld_${key}`,
  entity: "product",
  key,
  name: key,
  description: null,
  type,
  list: false,
  translated: false,
  rules: {},
  public: true,
  labels: {},
  ...extra,
})

function Host({ start, seen }: { start: FieldValues; seen: (value: FieldValues) => void }) {
  const [value, setValue] = useState(start)
  seen(value)
  return (
    <CustomFieldsEditor
      entity="product"
      product={{ productType: "Coffee > Beans" }}
      value={value}
      onChange={setValue}
    />
  )
}

function setup(fields: unknown[], start: FieldValues = {}) {
  mockApi({ "admin.me": me([]), "admin.fieldDefinitions.list": () => ({ items: fields }) })
  let latest = start
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Host
        start={start}
        seen={(value) => {
          latest = value
        }}
      />
    </QueryClientProvider>,
  )
  return () => latest
}

describe("CustomFieldsEditor", () => {
  it("edits numbers, measures and lists, and keeps what it does not know", async () => {
    const value = setup(
      [field("years", "integer"), field("net", "weight"), field("tags", "text", { list: true })],
      { erp: 7 },
    )
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText("years"), "12")
    await user.type(screen.getByLabelText("net"), "1.5")
    await user.type(screen.getByLabelText("tags"), "a")
    await user.click(screen.getByRole("button", { name: "Add another tags" }))
    await user.type(screen.getAllByRole("textbox")[1] as HTMLElement, "b")
    expect(value()).toEqual({
      erp: 7,
      years: 12,
      net: { value: 1.5, unit: "g" },
      tags: ["a", "b"],
    })
    await user.clear(screen.getByLabelText("years"))
    expect(value().years).toBeNull()
  })

  it("offers the allowed values", async () => {
    const value = setup([field("fabric", "text", { rules: { choices: ["Linen", "Wool"] } })])
    const user = userEvent.setup()
    await user.click(await screen.findByRole("combobox", { name: "fabric" }))
    await user.click(await screen.findByRole("option", { name: "Wool" }))
    expect(value()).toEqual({ fabric: "Wool" })
  })

  it("leaves out fields of other categories unless they hold a value", async () => {
    setup(
      [
        field("roast", "text", { rules: { categories: ["Coffee"] } }),
        field("glaze", "text", { rules: { categories: ["Mugs"] } }),
        field("volume", "text", { rules: { categories: ["Mugs"] } }),
      ],
      { volume: "large" },
    )
    expect(await screen.findByLabelText("roast")).toBeInTheDocument()
    expect(screen.getByLabelText("volume")).toHaveValue("large")
    expect(screen.queryByLabelText("glaze")).not.toBeInTheDocument()
  })

  it("edits money, a link and JSON", async () => {
    const value = setup([
      field("deposit", "money"),
      field("guide", "link"),
      field("data", "json"),
      field("heat", "measurement", { rules: { measure: "temperature" } }),
    ])
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText("deposit"), "12.50")
    await user.type(screen.getByLabelText("guide"), "https://a.example")
    await user.type(screen.getByLabelText("Text of guide"), "Guide")
    await user.type(screen.getByLabelText("heat"), "-4")
    const json = screen.getByLabelText("data")
    await user.type(json, '{{"a":')
    expect(screen.getByText(/not valid JSON/)).toBeInTheDocument()
    await user.type(json, "1}")
    expect(screen.queryByText(/not valid JSON/)).not.toBeInTheDocument()
    expect(value()).toEqual({
      deposit: { amount: 1250, currency: "USD" },
      guide: { text: "Guide", url: "https://a.example" },
      data: { a: 1 },
      heat: { value: -4, unit: "°C" },
    })
  })
})
