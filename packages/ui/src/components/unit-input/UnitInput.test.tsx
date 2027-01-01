import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, it } from "vitest"
import { UnitInput } from "./UnitInput"

function Harness() {
  const [sides, setSides] = useState(["30", ""])
  const [unit, setUnit] = useState("cm")
  return (
    <UnitInput
      unit={unit}
      unitLabel="Unit of length"
      units={[
        { value: "cm", label: "cm" },
        { value: "in", label: "in" },
      ]}
      onUnitChange={setUnit}
      parts={["Length", "Width"].map((label, at) => ({
        id: label,
        label,
        mark: label[0],
        value: sides[at] ?? "",
        onChange: (value) => setSides(sides.with(at, value)),
      }))}
    />
  )
}

it("keeps several numbers and their unit in one field", async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const width = screen.getByRole("textbox", { name: "Width" })
  await user.type(width, "1a2,5x")
  expect(width).toHaveValue("12,5")
  await user.keyboard("{ArrowUp}")
  expect(width).toHaveValue("13,5")
  expect(screen.getByRole("textbox", { name: "Length" })).toHaveValue("30")
  await user.click(screen.getByRole("combobox", { name: "Unit of length" }))
  await user.click(screen.getByRole("option", { name: "in" }))
  expect(screen.getByRole("combobox", { name: "Unit of length" })).toHaveTextContent("in")
})
