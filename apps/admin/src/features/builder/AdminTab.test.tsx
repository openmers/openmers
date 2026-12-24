import { act, render, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"
import { $channel } from "../../lib/channel"
import { AdminTab } from "./AdminTab"

afterEach(() => $channel.set(""))

it("loads the embedded admin again when the channel changes, at the page it shows", () => {
  render(<AdminTab initialPath="/orders" active onActivate={() => {}} />)
  const before = screen.getByTitle("Admin screen")
  expect(before).toHaveAttribute("src", expect.stringContaining("/orders"))

  act(() => $channel.set("eu"))
  const after = screen.getByTitle("Admin screen")
  expect(after).not.toBe(before)
  expect(after).toHaveAttribute("src", expect.stringContaining("/orders"))
})
