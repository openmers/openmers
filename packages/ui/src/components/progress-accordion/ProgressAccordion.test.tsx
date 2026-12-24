import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ProgressAccordionExample } from "./fixtures/ProgressAccordionExample"

const triggers = () => screen.getAllByRole("button")

describe("ProgressAccordion", () => {
  it("renders items with the divider styles", () => {
    render(<ProgressAccordionExample />)

    const items = document.querySelectorAll("[data-accordion-item]")
    expect(items).toHaveLength(2)
  })

  it("renders the open item and its content", () => {
    render(<ProgressAccordionExample />)

    expect(screen.getByText("Adres bilgileri")).toBeInTheDocument()
    expect(screen.getByText("Adres").closest("[data-accordion-item]")).toHaveAttribute(
      "data-state",
      "open",
    )
  })

  it("renders a status indicator per header", () => {
    render(<ProgressAccordionExample />)

    const indicators = document.querySelectorAll("[data-status]")
    expect(indicators[0]).toHaveAttribute("data-status", "completed")
    expect(indicators[1]).toHaveAttribute("data-status", "in-progress")
  })

  it("opens another item and reports the value", async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<ProgressAccordionExample onValueChange={onValueChange} />)

    await user.click(triggers()[1] as HTMLElement)

    expect(onValueChange).toHaveBeenCalledWith("odeme")
    expect(screen.getByText("Ödeme bilgileri")).toBeInTheDocument()
    expect(screen.getByText("Adres").closest("[data-accordion-item]")).toHaveAttribute(
      "data-state",
      "closed",
    )
  })

  it("closes the open item with a second click", async () => {
    const user = userEvent.setup()
    render(<ProgressAccordionExample />)

    await user.click(triggers()[0] as HTMLElement)
    expect(screen.getByText("Adres").closest("[data-accordion-item]")).toHaveAttribute(
      "data-state",
      "closed",
    )
  })

  it("exposes the trigger as an icon button with the rotating plus icon", () => {
    render(<ProgressAccordionExample />)

    const trigger = triggers()[0] as HTMLElement
    expect(trigger).toHaveAttribute("aria-expanded", "true")
    expect(trigger.querySelector("svg")).toHaveClass(
      "group-data-[state=open]:rotate-45",
      "transition-transform",
    )
  })
})
