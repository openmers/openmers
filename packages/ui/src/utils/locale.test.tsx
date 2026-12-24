import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { LocaleProvider, useLocale } from "./locale"

function Show() {
  return <span>{useLocale()}</span>
}

describe("useLocale", () => {
  it("falls back to the language of the kit", () => {
    render(<Show />)
    expect(screen.getByText("en")).toBeInTheDocument()
  })

  it("uses the nearest provider", () => {
    render(
      <LocaleProvider locale="tr">
        <Show />
      </LocaleProvider>,
    )
    expect(screen.getByText("tr")).toBeInTheDocument()
  })
})
