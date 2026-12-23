import { render, screen } from "@testing-library/react"
import { expect, it } from "vitest"
import { TaskList } from "./TaskList"

const set = (tasks: unknown[], status = "done") => ({
  name: "tasks_set",
  status,
  input: JSON.stringify({ tasks }),
})

it("shows the agent's last list, without what it cannot read", () => {
  const calls = [
    set([{ title: "Old", state: "todo" }]),
    set([
      { title: "Reviews", state: "done", note: "Photos are missing" },
      { title: "Points", state: "doing" },
      { title: "Odd", state: "constructor" },
      null,
    ]),
    { name: "tasks_set", status: "failed", input: "{" },
  ]
  render(<TaskList calls={calls} />)
  expect(screen.queryByText("Old")).not.toBeInTheDocument()
  expect(screen.queryByText("Odd")).not.toBeInTheDocument()
  expect(screen.getByText("Photos are missing")).toBeInTheDocument()
  expect(screen.getByText("Working")).toBeInTheDocument()
})
