import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it } from "vitest"
import { SetupGuide } from "./SetupGuide"

it("opens the first task left, and one at a time", async () => {
  const user = userEvent.setup()
  const step = (id: string, done: boolean) => ({ id, title: id, description: `About ${id}`, done })
  render(<SetupGuide title="Guide" steps={[step("a", true), step("b", false), step("c", false)]} />)
  expect(screen.getByText("1 of 3 done")).toBeInTheDocument()
  expect(screen.getByLabelText("Done")).toBeInTheDocument()
  expect(screen.getByText("About b")).toBeInTheDocument()

  await user.click(screen.getByRole("button", { name: "c" }))
  expect(screen.getByText("About c")).toBeInTheDocument()
  expect(screen.queryByText("About b")).not.toBeInTheDocument()

  await user.click(screen.getByRole("button", { name: "Collapse" }))
  expect(screen.queryByRole("button", { name: "c" })).not.toBeInTheDocument()
})
