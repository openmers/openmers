import { RichTextEditor as Editor, type RichTextEditorHandle } from "@openmers/ui/rich-text-editor"
import { useRef } from "react"
import { IMAGE_ACCEPT, uploadEditorImage } from "../lib/richTextImageUpload"
import { m } from "../paraglide/messages.js"
import { type Variable, VariableList } from "./VariableList"

export type RichTextEditorProps = {
  value: string
  onChange: (html: string) => void
  placeholder?: string
  disabled?: boolean
  /** `{{variables}}` the text may hold; they show as blocks, stand beside the text and are offered on typing @. */
  variables?: readonly Variable[]
  /** What the list of variables says below; the customers read the text unless told otherwise. */
  variablesHint?: string
  /** Only bold, italic, underline and links, for a chat message. */
  marksOnly?: boolean
  "aria-label"?: string
}

/** The kit's editor with images going to the media library. */
export function RichTextEditor({
  variables,
  variablesHint = m.click_one_or_type_in_the_text_customers(),
  ...rest
}: RichTextEditorProps) {
  const editor = useRef<RichTextEditorHandle>(null)
  const field = (
    <Editor
      ref={editor}
      className={
        variables &&
        "min-w-0 @2xl:h-136 @2xl:max-h-none @2xl:flex-1 [&_.tiptap]:min-h-96 @2xl:[&_.tiptap]:min-h-full"
      }
      variables={variables}
      {...(rest.marksOnly ? {} : { imageAccept: IMAGE_ACCEPT, onUploadImage: uploadEditorImage })}
      {...rest}
    />
  )
  if (!variables || rest.disabled) return field
  return (
    <div className="@container">
      <div className="flex flex-col gap-3 @2xl:flex-row">
        {field}
        <VariableList
          variables={variables}
          hint={variablesHint}
          onPick={(name) => editor.current?.insertVariable(name)}
        />
      </div>
    </div>
  )
}
