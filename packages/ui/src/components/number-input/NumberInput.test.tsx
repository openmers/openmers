import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, it } from "vitest"
import { Input } from "../input"

function Quantity({ onValue }: { onValue?: (value: string) => void }) {
  const [value, setValue] = useState("1")
  return (
    <Input
      type="number"
      aria-label="Quantity"
      min={1}
      max={12}
      value={value}
      onChange={(event) => {
        setValue(event.target.value)
        onValue?.(event.target.value)
      }}
    />
  )
}

it("steps with the buttons and the arrow keys, within the limits", async () => {
  const user = userEvent.setup()
  render(<Quantity />)
  const input = screen.getByLabelText("Quantity")
  expect(screen.getByRole("button", { name: "Decrease" })).toBeDisabled()
  await user.click(screen.getByRole("button", { name: "Increase" }))
  expect(input).toHaveValue(2)
  await user.type(input, "{ArrowDown}{Shift>}{ArrowUp}{/Shift}")
  expect(input).toHaveValue(11)
  await user.type(input, "{Shift>}{ArrowUp}{/Shift}")
  expect(input).toHaveValue(12)
  expect(screen.getByRole("button", { name: "Increase" })).toBeDisabled()
})

it("turns text fields for numbers into it too, but not codes", async () => {
  const user = userEvent.setup()
  const { rerender } = render(<Input inputMode="decimal" aria-label="Rate" defaultValue="12,50" />)
  await user.click(screen.getByRole("button", { name: "Increase" }))
  expect(screen.getByLabelText("Rate")).toHaveValue("13,50")

  rerender(<Input type="text" inputMode="numeric" aria-label="Code" />)
  expect(screen.queryByRole("button")).not.toBeInTheDocument()
})
