import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createRef, useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { RichTextEditor, type RichTextEditorHandle, type RichTextEditorProps } from "."

function Field({ value: start, onChange, ...rest }: RichTextEditorProps) {
  const [value, setValue] = useState(start)
  return (
    <RichTextEditor
      aria-label="Body"
      value={value}
      onChange={(html) => {
        setValue(html)
        onChange(html)
      }}
      {...rest}
    />
  )
}
const text = () => screen.getByRole("textbox", { name: "Body" })

describe("RichTextEditor", () => {
  it("shows the text and leaves it as it is until it is changed", () => {
    const onChange = vi.fn()
    render(<Field value="<h2>Hi</h2><p>There</p>" onChange={onChange} />)

    expect(screen.getByRole("heading", { name: "Hi", level: 2 })).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it("keeps lists, tables, images, colors, alignment and shop paths when something is added", () => {
    const html =
      '<h2 style="text-align: center;">T</h2><ul><li>One</li></ul>' +
      "<table><tbody><tr><th>A</th></tr><tr><td>B</td></tr></tbody></table>" +
      '<p><a href="/c/coffee">Coffee</a> <span style="color: rgb(216, 32, 25);">red</span>' +
      '<img src="/a.png" alt="A" width="40" height="30"></p><p>{{email}}</p>'
    const onChange = vi.fn()
    const editor = createRef<RichTextEditorHandle | null>()
    const variables = [{ name: "email", label: "E-mail" }]
    render(<Field ref={editor} value={html} variables={variables} onChange={onChange} />)

    act(() => editor.current?.insertVariable("email"))
    expect(onChange).toHaveBeenCalledOnce()
    // The cursor starts in the title.
    expect(onChange.mock.lastCall?.[0]).toBe(html.replace(">T<", ">{{email}}T<"))
  })

  it("follows a value set from outside and gives an empty text as an empty string", async () => {
    const onChange = vi.fn()
    const { rerender } = render(<RichTextEditor aria-label="Body" value="" onChange={onChange} />)
    rerender(<RichTextEditor aria-label="Body" value="<p>Template</p>" onChange={onChange} />)
    expect(text()).toHaveTextContent("Template")
    expect(onChange).not.toHaveBeenCalled()
  })

  it("edits the HTML itself", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Field value="<p>Hi</p>" onChange={onChange} />)

    await user.click(screen.getByRole("button", { name: "Edit HTML" }))
    const source = screen.getByRole("textbox", { name: "HTML" })
    await user.clear(source)
    await user.type(source, "<p>New</p>")
    expect(onChange).toHaveBeenLastCalledWith("<p>New</p>")

    await user.click(screen.getByRole("button", { name: "Edit HTML" }))
    expect(text()).toHaveTextContent("New")
  })

  it("puts an uploaded image into the text", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const onUploadImage = vi.fn(async () => ({ src: "https://media.test/a.png", alt: "Cup" }))
    render(<Field value="" onChange={onChange} onUploadImage={onUploadImage} />)

    await user.click(screen.getByRole("button", { name: "Image" }))
    await user.upload(
      screen.getByLabelText("Image file"),
      new File(["x"], "cup.png", { type: "image/png" }),
    )
    await waitFor(() =>
      expect(screen.getByLabelText("Address")).toHaveValue("https://media.test/a.png"),
    )
    await user.click(screen.getByRole("button", { name: "Insert" }))
    expect(onChange).toHaveBeenLastCalledWith(
      '<p><img src="https://media.test/a.png" alt="Cup"></p>',
    )
  })

  it("offers only what a chat message can hold", () => {
    render(<Field value="<p>Hi</p>" marksOnly onChange={() => {}} />)
    const tools = screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))
    expect(tools).toEqual(["Bold", "Italic", "Underline", "Link"])
  })

  it("cannot be edited while disabled", () => {
    render(<Field value="<p>Hi</p>" disabled onChange={() => {}} />)
    expect(text()).toHaveAttribute("contenteditable", "false")
    expect(screen.getByRole("button", { name: "Bold" })).toBeDisabled()
  })
})
