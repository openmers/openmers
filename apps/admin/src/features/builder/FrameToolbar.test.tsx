import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it, vi } from "vitest"
import { FrameToolbar } from "./FrameToolbar"

it("follows the frame's address, and keeps what is typed until it moves", async () => {
  const user = userEvent.setup()
  const onGo = vi.fn()
  const bar = (path: string) => (
    <FrameToolbar label="Address" path={path} onGo={onGo} onReload={() => {}} openHref="/" />
  )
  const { rerender } = render(bar("/orders"))
  const field = screen.getByLabelText("Address")
  await user.clear(field)
  await user.type(field, "stock")
  rerender(bar("/orders"))
  expect(field).toHaveValue("stock")
  await user.keyboard("{Enter}")
  expect(onGo).toHaveBeenCalledWith("/stock")
  rerender(bar("/products"))
  expect(field).toHaveValue("/products")
})
