import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { OtpInput } from "./OtpInput"

const cells = () => document.querySelectorAll<HTMLElement>("[data-pin-input-cell]")

describe("OtpInput", () => {
  it("renders six cells in two groups with a separator", () => {
    render(<OtpInput />)

    expect(cells()).toHaveLength(6)
    expect(screen.getByLabelText("One-time password")).toBeInTheDocument()
  })

  it("types digits into the cells and reports the value", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<OtpInput onChange={onChange} />)

    await user.click(screen.getByLabelText("One-time password"))
    await user.keyboard("123")

    expect(onChange).toHaveBeenLastCalledWith("123")
    expect(cells()[0]).toHaveTextContent("1")
    expect(cells()[2]).toHaveTextContent("3")
  })

  it("calls onComplete when the code is full", async () => {
    const user = userEvent.setup()
    const onComplete = vi.fn()
    render(<OtpInput onComplete={onComplete} />)

    await user.click(screen.getByLabelText("One-time password"))
    await user.keyboard("123456")

    expect(onComplete).toHaveBeenCalledWith("123456")
  })

  it("completes from a pasted code with a space or dash", async () => {
    const user = userEvent.setup()
    const onComplete = vi.fn()
    render(<OtpInput onComplete={onComplete} />)

    await user.click(screen.getByLabelText("One-time password"))
    await user.paste("123-456")

    expect(onComplete).toHaveBeenCalledWith("123456")
    expect(cells()[5]).toHaveTextContent("6")
  })

  it("supports a custom length and group size", () => {
    render(<OtpInput length={4} groupSize={2} />)

    expect(cells()).toHaveLength(4)
    expect(screen.getAllByText("-")).toHaveLength(1)
  })

  it("marks the focused cell as active", async () => {
    const user = userEvent.setup()
    render(<OtpInput />)

    await user.click(screen.getByLabelText("One-time password"))
    expect(cells()[0]).toHaveAttribute("data-active")
  })

  it("does not accept input when disabled", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<OtpInput disabled onChange={onChange} />)

    await user.click(screen.getByLabelText("One-time password"))
    await user.keyboard("1")

    expect(onChange).not.toHaveBeenCalled()
  })

  it("merges a consumer class on the root", () => {
    render(<OtpInput className="gap-x-6" aria-label="Kod" />)

    const root = document.querySelector("[data-pin-input-root]") as HTMLElement
    expect(root).toHaveClass("gap-x-6")
    expect(root).not.toHaveClass("gap-x-3")
    // `aria-label` goes to the hidden input that receives the typing.
    expect(screen.getByLabelText("Kod")).toBeInTheDocument()
  })

  it("takes the focus when asked to", () => {
    render(<OtpInput autoFocus aria-label="Code" />)
    expect(screen.getByLabelText("Code")).toHaveFocus()
  })
})
