import { RichTextEditor } from "@openmers/ui/rich-text-editor"
import { useState } from "react"

export default function Example() {
  const [html, setHtml] = useState(
    "<p>Made of <strong>stoneware</strong>, safe in the dishwasher.</p>",
  )
  return <RichTextEditor value={html} onChange={setHtml} aria-label="Description" />
}
