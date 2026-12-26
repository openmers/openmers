import { CodeEditor } from "@openmers/ui"
import { useState } from "react"

export default function Example() {
  const [code, setCode] = useState("<p>\n  Hello {{name}}\n</p>")
  return <CodeEditor language="html" value={code} onChange={setCode} aria-label="Template" />
}
