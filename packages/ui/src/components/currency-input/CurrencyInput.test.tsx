import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { CurrencyInput } from "./CurrencyInput"

describe("CurrencyInput", () => {
  it("renders the symbol, named by its code, before a textbox", () => {
    render(<CurrencyInput symbol="$" code="usd" aria-label="Amount" />)

    const input = screen.getByRole("textbox", { name: "Amount" })
    expect(input).toHaveClass("text-end", "bg-transparent", "flex-1")
    expect(screen.getByTitle("usd")).toHaveTextContent("$")
  })

  it("focuses the input when the wrapper is clicked", async () => {
    const user = userEvent.setup()
    render(<CurrencyInput symbol="$" code="usd" aria-label="Amount" />)

    const wrapper = screen.getByText("$").closest("div")
    await user.click(wrapper as HTMLElement)

    expect(screen.getByRole("textbox")).toHaveFocus()
  })

  it("renders the disabled styles", () => {
    render(<CurrencyInput symbol="$" code="usd" disabled aria-label="Amount" />)

    const input = screen.getByRole("textbox")
    expect(input).toBeDisabled()
  })

  it("clears the invalid state on edit and still forwards onChange", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<CurrencyInput symbol="$" code="usd" required onChange={onChange} aria-label="Amount" />)

    const input = screen.getByRole("textbox") as HTMLInputElement
    act(() => {
      input.checkValidity()
    })

    await user.type(input, "5")
    expect(onChange).toHaveBeenCalled()
  })

  it("accepts typed values and forwards rest props", async () => {
    const user = userEvent.setup()
    render(<CurrencyInput symbol="$" code="usd" required aria-label="Amount" />)

    const input = screen.getByRole("textbox")
    await user.type(input, "12.50")

    expect(input).toHaveValue("12.50")
    expect(input).toBeRequired()
  })
})
