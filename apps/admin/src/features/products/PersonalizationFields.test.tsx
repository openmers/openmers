import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { PersonalizationFields } from "./PersonalizationFields"
import { emptyPersonalizationField, type PersonalizationValues } from "./personalizationForm"

function Harness({
  initial,
  disabled = false,
}: {
  initial: PersonalizationValues
  disabled?: boolean
}) {
  const [value, setValue] = useState(initial)
  return <PersonalizationFields value={value} disabled={disabled} onChange={setValue} />
}

const withOne: PersonalizationValues = {
  enabled: true,
  fields: [{ ...emptyPersonalizationField(), label: "Name" }],
}

describe("PersonalizationFields", () => {
  it("adds a field from below the page, and a cancelled one leaves no trace", async () => {
    const user = userEvent.setup()
    render(<Harness initial={{ enabled: false, fields: [] }} />)

    await user.click(screen.getByLabelText("Enable personalization"))
    await user.click(screen.getByRole("button", { name: "Add field" }))
    await user.type(screen.getByLabelText("Label"), "Birthday")
    await user.click(screen.getByRole("button", { name: "Discard" }))
    expect(screen.queryByText("Birthday")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Add field" }))
    await user.type(screen.getByLabelText("Label"), "Birthday")
    await user.click(screen.getByRole("combobox", { name: /^Type/ }))
    await user.type(screen.getByRole("combobox", { name: "Search types" }), "date{Enter}")
    await user.click(screen.getByRole("button", { name: "Add" }))
    expect(screen.getByRole("button", { name: "Edit Birthday" })).toHaveTextContent("Date")

    await user.click(screen.getByRole("button", { name: "Remove Birthday" }))
    expect(screen.queryByText("Birthday")).not.toBeInTheDocument()
  })

  it("asks for the choices of a choice list", async () => {
    const user = userEvent.setup()
    render(<Harness initial={withOne} />)
    await user.click(screen.getByRole("button", { name: "Edit Name" }))
    expect(screen.getByLabelText("Max length")).toBeInTheDocument()
    await user.click(screen.getByRole("combobox", { name: /^Type/ }))
    await user.click(screen.getAllByRole("option", { name: "Choice list" })[0] as HTMLElement)
    expect(screen.queryByLabelText("Max length")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Done" }))
    expect(screen.getByText(/at least one option/)).toBeInTheDocument()
    await user.type(screen.getByLabelText("Choice 1"), "Small{Enter}")
    expect(screen.getByLabelText("Choice 2")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Done" }))
    expect(screen.getByRole("button", { name: "Edit Name" })).toHaveTextContent("Choice list")
  })

  it("keeps the section disabled without products:write", () => {
    render(<Harness initial={withOne} disabled />)

    expect(screen.getByLabelText("Enable personalization")).toBeDisabled()
    expect(screen.getByRole("button", { name: "Edit Name" })).toBeDisabled()
  })
})
