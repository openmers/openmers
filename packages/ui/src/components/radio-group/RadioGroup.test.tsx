import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { RadioGroupExample } from "./fixtures/RadioGroupExample"
import { RadioGroup } from "./RadioGroup"

describe("RadioGroup", () => {
  it("renders a radiogroup with its items", () => {
    render(<RadioGroupExample />)

    expect(screen.getByRole("radiogroup", { name: "Renk" })).toHaveClass("grid", "gap-2")
    expect(screen.getAllByRole("radio")).toHaveLength(4)
    expect(screen.getByRole("radio", { name: "Kırmızı" })).toBeChecked()
  })

  it("selects a radio item on click", async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<RadioGroupExample onValueChange={onValueChange} />)

    await user.click(screen.getByRole("radio", { name: "Mavi" }))

    expect(screen.getByRole("radio", { name: "Mavi" })).toBeChecked()
    expect(screen.getByRole("radio", { name: "Kırmızı" })).not.toBeChecked()
    expect(onValueChange).toHaveBeenCalledWith("b")
  })

  it("moves the selection with the arrow keys", async () => {
    const user = userEvent.setup()
    render(<RadioGroupExample />)

    await user.click(screen.getByRole("radio", { name: "Kırmızı" }))
    // Selection follows focus only while the arrow key is held, as in a real browser.
    await user.keyboard("{ArrowDown>}")
    await waitFor(() => expect(screen.getByRole("radio", { name: "Mavi" })).toBeChecked())
    await user.keyboard("{/ArrowDown}")
  })

  it("does not select a disabled item", async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<RadioGroupExample onValueChange={onValueChange} />)

    const disabled = screen.getByRole("radio", { name: "Yeşil" })
    expect(disabled).toHaveAttribute("data-disabled")

    await user.click(disabled)
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("renders the choice box with a label and description", () => {
    render(<RadioGroupExample />)

    const choiceBox = screen.getByRole("radio", { name: /Turuncu/ })
    expect(choiceBox).toHaveAttribute("aria-describedby")
  })

  it("merges a consumer class and passes rest props on the root", () => {
    render(<RadioGroup className="gap-4" aria-label="Grup" />)

    const group = screen.getByRole("radiogroup", { name: "Grup" })
    expect(group).toHaveClass("gap-4")
    expect(group).not.toHaveClass("gap-2")
  })
})
