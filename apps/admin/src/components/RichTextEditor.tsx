import {
  RichTextEditor as Editor,
  type RichTextEditorHandle,
  type TextVariable,
} from "@openmers/ui/rich-text-editor"
import { useRef } from "react"
import { IMAGE_ACCEPT, uploadEditorImage } from "../lib/richTextImageUpload"
import { VariableList } from "./VariableList"

export type RichTextEditorProps = {
  value: string
  onChange: (html: string) => void
  placeholder?: string
  disabled?: boolean
  /** `{{variables}}` the text may hold; they show as blocks and are offered on typing @. */
  variables?: readonly TextVariable[]
}

/** The kit's editor with images going to the media library. */
export function RichTextEditor({ variables, ...rest }: RichTextEditorProps) {
  const editor = useRef<RichTextEditorHandle>(null)
  const field = (
    <Editor
      ref={editor}
      variables={variables}
      imageAccept={IMAGE_ACCEPT}
      onUploadImage={uploadEditorImage}
      {...rest}
    />
  )
  if (!variables || rest.disabled) return field
  return (
    <div className="flex flex-col gap-2">
      <VariableList variables={variables} onPick={(name) => editor.current?.insertVariable(name)} />
      {field}
    </div>
  )
}
