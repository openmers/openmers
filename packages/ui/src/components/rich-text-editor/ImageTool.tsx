import { type Editor, useEditorState } from "@tiptap/react"
import { ImageIcon } from "lucide-react"
import { type ChangeEvent, type FormEvent, useRef, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { Button } from "../../ui/button"
import { Input } from "../../ui/input"
import { Label } from "../../ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover"
import { Tool } from "./Tool"

export type EditorImage = { src: string; alt: string }
/** Stores the file and gives its public address; `null` when it failed and the user was told. */
export type UploadImage = (file: File) => Promise<EditorImage | null>

const EMPTY: EditorImage = { src: "", alt: "" }

/** Puts an image in the text, or changes the one that is selected. */
export function ImageTool({
  editor,
  disabled,
  accept,
  onUpload,
}: {
  editor: Editor
  disabled: boolean
  accept: string
  onUpload: UploadImage
}) {
  const [open, setOpen] = useState(false)
  const [image, setImage] = useState(EMPTY)
  const [uploading, setUploading] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const active = useEditorState({ editor, selector: ({ editor }) => editor.isActive("image") })

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0]
    event.target.value = ""
    if (!picked) return
    setUploading(true)
    const stored = await onUpload(picked)
    setUploading(false)
    if (stored) setImage((current) => ({ src: stored.src, alt: current.alt || stored.alt }))
  }

  function apply(event: FormEvent) {
    event.preventDefault()
    event.stopPropagation()
    const next = { src: image.src.trim(), alt: image.alt.trim() }
    const chain = editor.chain().focus()
    if (active) chain.updateAttributes("image", next).run()
    else chain.setImage(next).run()
    setOpen(false)
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        const { src, alt } = active ? editor.getAttributes("image") : EMPTY
        setImage({ src: src ?? "", alt: alt ?? "" })
        setOpen(next)
      }}
    >
      <PopoverTrigger asChild>
        <Tool label={m.image()} active={active} disabled={disabled}>
          <ImageIcon />
        </Tool>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="p-3"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <form className="flex flex-col gap-3" onSubmit={apply}>
          <input
            ref={file}
            type="file"
            accept={accept}
            aria-label={m.image_file()}
            className="hidden"
            onChange={upload}
          />
          <Button
            type="button"
            variant="secondary"
            loading={uploading}
            onClick={() => file.current?.click()}
          >
            {m.upload_an_image()}
          </Button>
          <Label className="flex-col items-start gap-1.5">
            {m.address()}
            <Input
              required
              value={image.src}
              onChange={(event) => setImage({ ...image, src: event.target.value })}
            />
          </Label>
          <Label className="flex-col items-start gap-1.5">
            {m.description_for_screen_readers()}
            <Input
              value={image.alt}
              onChange={(event) => setImage({ ...image, alt: event.target.value })}
            />
          </Label>
          <Button type="submit" className="self-end" disabled={uploading || !image.src.trim()}>
            {active ? m.update() : m.insert()}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}
