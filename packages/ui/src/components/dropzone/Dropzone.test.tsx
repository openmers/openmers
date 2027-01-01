import { fireEvent, render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import { Dropzone } from "./Dropzone"

it("takes dropped files of the right type and reports the others", () => {
  const onFiles = vi.fn()
  const onReject = vi.fn()
  render(<Dropzone accept="image/*,.pdf" aria-label="Add" onFiles={onFiles} onReject={onReject} />)
  const picture = new File(["x"], "x.png", { type: "image/png" })
  const text = new File(["x"], "x.txt", { type: "text/plain" })
  const zone = screen.getByRole("button", { name: "Add" })
  fireEvent.dragOver(zone, { dataTransfer: { types: ["Files"] } })
  expect(zone).toHaveAttribute("data-over")
  fireEvent.drop(zone, { dataTransfer: { types: ["Files"], files: [picture, text] } })
  expect(onFiles).toHaveBeenCalledWith([picture])
  expect(onReject).toHaveBeenCalledWith([text])
  expect(zone).not.toHaveAttribute("data-over")
})
