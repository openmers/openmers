import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { expect, it } from "vitest"
import { MoneyField } from "./ScaledInput"

function Harness({ currency, start }: { currency: string | null | undefined; start: string }) {
  const [value, setValue] = useState(start)
  return (
    <>
      <MoneyField id="fee" label="Fee" currency={currency} value={value} onChange={setValue} />
      <output>{value}</output>
    </>
  )
}

it("shows and edits the amount in the currency while the form keeps minor units", async () => {
  const user = userEvent.setup()
  const { rerender } = render(<Harness currency={null} start="1250" />)
  expect(screen.getByRole("textbox")).toBeDisabled()
  rerender(<Harness currency="USD" start="1250" />)
  const input = screen.getByLabelText("Fee (USD)")
  expect(input).toHaveValue("12.50")
  await user.clear(input)
  expect(screen.getByRole("status")).toHaveTextContent("")
  await user.type(input, "5.")
  expect(input).toHaveValue("5.")
  expect(screen.getByRole("status")).toHaveTextContent("500")
  await user.type(input, "255")
  expect(screen.getByRole("status")).toHaveTextContent("invalid")
  // the same stored amount in a currency without decimals
  rerender(<Harness currency={undefined} start="1250" />)
  expect(screen.getByLabelText("Fee (minor units)")).toBeEnabled()
})
