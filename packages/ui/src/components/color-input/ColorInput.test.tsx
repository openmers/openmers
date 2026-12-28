import { fireEvent, render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import { ColorInput } from "./ColorInput"

it("takes a color from the swatch or as text, and shows the default without one", () => {
  const change = vi.fn()
  const { rerender } = render(
    <ColorInput aria-label="Primary" value="" fallback="#171717" onValueChange={change} />,
  )
  const swatch = screen.getByLabelText("Pick a color")
  expect(swatch).toHaveValue("#171717")
  expect(screen.getByRole("textbox", { name: "Primary" })).toHaveAttribute("placeholder", "#171717")
  fireEvent.change(swatch, { target: { value: "#aa0000" } })
  expect(change).toHaveBeenLastCalledWith("#aa0000")
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "#ab" } })
  expect(change).toHaveBeenLastCalledWith("#ab")
  rerender(<ColorInput aria-label="Primary" value="#abc" onValueChange={change} />)
  expect(swatch).toHaveValue("#aabbcc")
})
