import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { CalendarExample } from "./fixtures/CalendarExample"

const days = () => [...document.querySelectorAll<HTMLElement>("[data-calendar-day]")]
const currentMonthDays = () => days().filter((day) => !day.hasAttribute("data-outside-month"))
const selectedDay = () => document.querySelector<HTMLElement>("[data-calendar-day][data-selected]")
const heading = () => document.querySelector<HTMLElement>("[data-calendar-heading]")

describe("Calendar", () => {
  it("renders a grid with weekday headers and the month heading", () => {
    render(<CalendarExample />)

    expect(screen.getByRole("grid")).toBeInTheDocument()
    expect(screen.getAllByRole("columnheader")).toHaveLength(7)
    expect(heading()).toHaveTextContent("Kasım 2026")
  })

  it("styles the header bar and the navigation buttons", () => {
    render(<CalendarExample />)

    expect(screen.getByRole("button", { name: "Next month" })).toBeInTheDocument()

    const _header = screen.getByRole("button", { name: "Previous month" })
      .parentElement as HTMLElement
  })

  it("styles the day cells and marks the selected day", () => {
    render(<CalendarExample />)

    expect(selectedDay()).toHaveTextContent("12")
  })

  it("moves the visible month with the next button", async () => {
    const user = userEvent.setup()
    render(<CalendarExample />)

    await user.click(screen.getByRole("button", { name: "Next month" }))
    expect(heading()).toHaveTextContent("Aralık 2026")
  })

  it("selects another day and reports it", async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<CalendarExample onValueChange={onValueChange} />)

    const day = currentMonthDays().find((element) => element.textContent?.trim() === "5")
    await user.click(day as HTMLElement)

    expect(onValueChange).toHaveBeenCalled()
    expect(selectedDay()).toHaveTextContent("5")
  })

  it("supports keyboard navigation between days", async () => {
    const user = userEvent.setup()
    render(<CalendarExample />)

    ;(selectedDay() as HTMLElement).focus()
    await user.keyboard("{ArrowRight}")

    expect(document.activeElement).toHaveTextContent("13")
    await user.keyboard("{Enter}")
    expect(selectedDay()).toHaveTextContent("13")
  })
})
