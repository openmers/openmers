import { fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { expect, it } from "vitest"
import { HtmlEditor } from "./HtmlEditor"

function Mail() {
  const [html, setHtml] = useState("<p>Hi</p>")
  return (
    <HtmlEditor
      id="mail"
      value={html}
      variables={["label.total", "name", "#each lines"]}
      disabled={false}
      onChange={setHtml}
    />
  )
}

it("finds a field and puts it where the cursor is", () => {
  render(<Mail />)
  const text = screen.getAllByRole<HTMLTextAreaElement>("textbox")[0] as HTMLTextAreaElement
  text.setSelectionRange(3, 5)
  fireEvent.click(screen.getByRole("button", { name: "name" }))
  expect(text).toHaveValue("<p>{{name}}</p>")

  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "LINES" } })
  expect(screen.queryByRole("button", { name: "name" })).toBeNull()
  const lists = within(screen.getByRole("group", { name: "Lists that repeat" }))
  fireEvent.click(lists.getByRole("button", { name: "lines" }))
  expect(text.value).toContain("{{#each lines}}\n{{/each}}")
})
