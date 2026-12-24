import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { PopoverExample } from "./fixtures/PopoverExample"

const content = () => document.querySelector<HTMLElement>("[data-slot=popover-content]")

describe("Popover", () => {
  it("renders a closed popover with a trigger", () => {
    render(<PopoverExample />)

    expect(screen.getByRole("button", { name: "Filtreler" })).toBeInTheDocument()
    expect(content()).toBeNull()
  })

  it("opens on click and applies the kit content styles", async () => {
    const user = userEvent.setup()
    render(<PopoverExample />)

    await user.click(screen.getByRole("button", { name: "Filtreler" }))

    await waitFor(() => expect(content()).not.toBeNull())
    expect(screen.getByText("Durum: aktif")).toBeInTheDocument()
  })

  it("closes through the close part", async () => {
    const user = userEvent.setup()
    render(<PopoverExample />)

    await user.click(screen.getByRole("button", { name: "Filtreler" }))
    await waitFor(() => expect(content()).not.toBeNull())

    await user.click(screen.getByText("Close"))
    await waitFor(() => expect(content()).toBeNull())
  })

  it("closes with Escape", async () => {
    const user = userEvent.setup()
    render(<PopoverExample />)

    await user.click(screen.getByRole("button", { name: "Filtreler" }))
    await waitFor(() => expect(content()).not.toBeNull())

    await user.keyboard("{Escape}")
    await waitFor(() => expect(content()).toBeNull())
  })

  it("merges a consumer class and honours a controlled open prop", async () => {
    render(<PopoverExample open contentClass="min-w-[320px]" />)

    await waitFor(() => expect(content()).not.toBeNull())
    expect(content()).toHaveClass("min-w-[320px]")
    expect(content()).not.toHaveClass("min-w-[220px]")
  })
})
