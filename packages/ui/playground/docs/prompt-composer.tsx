import {
  PromptComposer,
  PromptComposerInput,
  PromptComposerSubmit,
  PromptComposerToolbar,
} from "@openmers/ui"
import { useState } from "react"

export default function Example() {
  const [text, setText] = useState("Which products ran out this week?")
  return (
    <PromptComposer value={text} onValueChange={setText} onSubmit={() => setText("")}>
      <PromptComposerInput placeholder="Ask something" aria-label="Message" />
      <PromptComposerToolbar>
        <PromptComposerSubmit className="ms-auto" aria-label="Send" />
      </PromptComposerToolbar>
    </PromptComposer>
  )
}
