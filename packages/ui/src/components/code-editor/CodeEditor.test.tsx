import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { CodeEditor } from "./CodeEditor"
import { breakLines, highlight } from "./highlight"

const kinds = (code: string, language: "html" | "javascript" | "json" = "html") =>
  highlight(code, language)
    .flat()
    .flatMap(({ text, kind }) => (kind ? [`${kind}:${text}`] : []))

describe("highlight", () => {
  it("tells the parts of HTML apart, also a variable inside an attribute", () => {
    expect(kinds('<!-- a --><a href="{{ url }}" id="b">{{#if x}}Hi</a>')).toEqual([
      "comment:<!-- a -->",
      "tag:<a",
      "attribute:href",
      'string:"',
      "variable:{{ url }}",
      'string:"',
      "attribute:id",
      'string:"b"',
      "tag:>",
      "variable:{{#if x}}",
      "tag:</a",
      "tag:>",
    ])
  })

  it("reads scripts and JSON", () => {
    expect(kinds("const a = `x` // 1", "javascript")).toEqual([
      "keyword:const",
      "string:`x`",
      "comment:// 1",
    ])
    expect(kinds('{"a": "b", "c": 1.5}', "json")).toEqual([
      'attribute:"a"',
      'string:"b"',
      'attribute:"c"',
      "number:1.5",
    ])
  })

  it.each(["", "a < b <p\n", '<p class="x\ny">\n\n<!-- open\n', "<a href='", "{{ {{ }}"])(
    "loses no letter of %j",
    (code) => {
      const lines = highlight(code, "html").map((line) => line.map(({ text }) => text).join(""))
      expect(lines.join("\n")).toBe(code)
    },
  )
})

describe("breakLines", () => {
  it("puts blocks on lines of their own and leaves written lines alone", () => {
    expect(breakLines("<p>a<br>b</p><p>c</p>")).toBe("<p>a<br>\nb</p>\n<p>c</p>")
    expect(breakLines("<p>a</p><p>b</p>\n")).toBe("<p>a</p><p>b</p>\n")
    expect(breakLines("<pre>a<br>b</pre>")).toBe("<pre>a<br>b</pre>")
  })
})

function Field({ onChange }: { onChange: (code: string) => void }) {
  const [code, setCode] = useState("<p>a</p><p>b</p>")
  return (
    <CodeEditor
      aria-label="HTML"
      language="html"
      value={code}
      onChange={(next) => {
        setCode(next)
        onChange(next)
      }}
    />
  )
}

describe("CodeEditor", () => {
  it("is a text field that gives back what is typed", async () => {
    const onChange = vi.fn()
    render(<Field onChange={onChange} />)
    const field = screen.getByRole("textbox", { name: "HTML" })
    expect(field).toHaveValue("<p>a</p>\n<p>b</p>")
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.clear(field)
    await userEvent.type(field, "<p>c</p><p>d</p>")
    expect(field).toHaveValue("<p>c</p><p>d</p>")
    expect(onChange).toHaveBeenLastCalledWith("<p>c</p><p>d</p>")
  })
})
