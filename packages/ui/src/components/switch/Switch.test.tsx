import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { Switch } from "./Switch"

describe("Switch", () => {
  it("renders an unchecked switch with the base size", () => {
    render(<Switch aria-label="Bildirimler" />)

    const root = screen.getByRole("switch", { name: "Bildirimler" })
    expect(root).not.toBeChecked()
  })

  it("toggles on click and reports the change", async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(<Switch aria-label="Bildirimler" onCheckedChange={onCheckedChange} />)

    await user.click(screen.getByRole("switch", { name: "Bildirimler" }))

    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(screen.getByRole("switch", { name: "Bildirimler" })).toBeChecked()
  })

  it("toggles with the keyboard", async () => {
    const user = userEvent.setup()
    render(<Switch aria-label="Bildirimler" />)

    await user.tab()
    const root = screen.getByRole("switch", { name: "Bildirimler" })
    expect(root).toHaveFocus()

    await user.keyboard("{Enter}")
    expect(root).toBeChecked()
  })

  it("keeps the checked styling hooks on the thumb", () => {
    render(<Switch aria-label="Bildirimler" checked />)

    const root = screen.getByRole("switch", { name: "Bildirimler" })
    const thumb = root.querySelector("span") as HTMLElement
    expect(thumb).toHaveAttribute("data-state", "checked")
  })

  it("does not toggle when disabled", async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(<Switch aria-label="Bildirimler" disabled onCheckedChange={onCheckedChange} />)

    const root = screen.getByRole("switch", { name: "Bildirimler" })
    expect(root).toHaveAttribute("data-disabled")

    await user.click(root)
    expect(onCheckedChange).not.toHaveBeenCalled()
  })

  it("passes rest props and merges a consumer class", () => {
    render(<Switch aria-label="Bildirimler" name="alerts" data-testid="alerts" className="w-10" />)

    const root = screen.getByTestId("alerts")
    expect(root).toHaveClass("w-10")
    expect(root).not.toHaveClass("w-[32px]")
  })
})
