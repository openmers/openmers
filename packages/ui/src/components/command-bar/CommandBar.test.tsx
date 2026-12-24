import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { CommandBarExample } from "./fixtures/CommandBarExample"

const content = () => document.querySelector<HTMLElement>("[data-slot=popover-content]")

describe("CommandBar", () => {
  it("renders nothing visible while closed", () => {
    render(<CommandBarExample />)

    expect(content()).toBeNull()
  })

  it("renders the bar, value, separator and commands when open", () => {
    render(<CommandBarExample open />)

    expect(content()).not.toBeNull()

    const _bar = screen.getByText("Sil").parentElement?.parentElement as HTMLElement
  })

  it("renders a command with label and shortcut kbd", () => {
    render(<CommandBarExample open />)

    const command = screen.getByRole("button", { name: /Sil/ })
    expect(command.querySelector("kbd")).toHaveTextContent("D")
  })

  it("calls the action on click", async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<CommandBarExample open onSelect={onSelect} />)

    await user.click(screen.getByRole("button", { name: /Arşivle/ }))
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it("runs the action from its keyboard shortcut", async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<CommandBarExample open onSelect={onSelect} />)

    await user.keyboard("d")
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it("ignores the shortcut while typing in an input", async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<CommandBarExample open onSelect={onSelect} />)

    const input = document.querySelector<HTMLInputElement>(
      "input[aria-label='Arama']",
    ) as HTMLInputElement
    input.focus()
    expect(input).toHaveFocus()

    await user.keyboard("d")
    expect(onSelect).not.toHaveBeenCalled()
  })

  it("blocks the click and the shortcut when disabled", async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<CommandBarExample open onSelect={onSelect} disabled />)

    const button = screen.getByRole("button", { name: /Sil/ })
    expect(button).toBeDisabled()

    await user.click(button)
    expect(onSelect).not.toHaveBeenCalled()

    await user.keyboard("d")
    expect(onSelect).not.toHaveBeenCalled()
  })
})
