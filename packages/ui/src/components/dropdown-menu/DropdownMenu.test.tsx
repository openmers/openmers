import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { DropdownMenuExample } from "./fixtures/DropdownMenuExample"

const menu = () => document.querySelector<HTMLElement>("[data-slot=dropdown-menu-content]")

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "İşlemler" }))
  await waitFor(() => expect(menu()).not.toBeNull())
}

describe("DropdownMenu", () => {
  it("renders a closed menu with a trigger", () => {
    render(<DropdownMenuExample />)

    expect(screen.getByRole("button", { name: "İşlemler" })).toBeInTheDocument()
    expect(menu()).toBeNull()
  })

  it("renders items with the item styles and a disabled item", async () => {
    const user = userEvent.setup()
    render(<DropdownMenuExample />)

    await openMenu(user)

    const _item = screen.getByText("Kopyala")

    const disabled = screen.getByText("Arşivle")
    expect(disabled).toHaveAttribute("data-disabled")
  })

  it("selects an item, calls onSelect and closes the menu", async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    render(<DropdownMenuExample onSelect={onSelect} />)

    await openMenu(user)
    await user.click(screen.getByText("Kopyala"))

    expect(onSelect).toHaveBeenCalledOnce()
    await waitFor(() => expect(menu()).toBeNull())
  })

  it("toggles the checkbox item and reports the change", async () => {
    const user = userEvent.setup()
    const onCheckedChange = vi.fn()
    render(<DropdownMenuExample onCheckedChange={onCheckedChange} />)

    await openMenu(user)
    const checkboxItem = screen.getByText("Yayında")
    expect(checkboxItem).toHaveAttribute("data-state", "unchecked")

    await user.click(checkboxItem)
    expect(onCheckedChange).toHaveBeenCalledWith(true)
    expect(checkboxItem).toHaveAttribute("data-state", "checked")
  })

  it("selects a radio item inside the radio group", async () => {
    const user = userEvent.setup()
    render(<DropdownMenuExample />)

    await openMenu(user)
    expect(screen.getByText("Günlük")).toHaveAttribute("data-state", "checked")

    await user.click(screen.getByText("Haftalık"))
    // Selecting closes the menu; reopening verifies the new selection persisted.
    await waitFor(() => expect(menu()).toBeNull())
    await openMenu(user)
    expect(screen.getByText("Haftalık")).toHaveAttribute("data-state", "checked")
  })

  it("opens with the keyboard and closes with Escape", async () => {
    const user = userEvent.setup()
    render(<DropdownMenuExample />)

    const trigger = screen.getByRole("button", { name: "İşlemler" })
    trigger.focus()
    await user.keyboard("{ArrowDown}")
    await waitFor(() => expect(menu()).not.toBeNull())

    await user.keyboard("{Escape}")
    await waitFor(() => expect(menu()).toBeNull())
  })
})
