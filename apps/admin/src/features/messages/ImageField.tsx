import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { Button } from "@openmers/ui"
import { useRef, useState } from "react"
import { IMAGE_ACCEPT, uploadEditorImage } from "../../lib/richTextImageUpload"
import { m } from "../../paraglide/messages.js"
import { TextField } from "./BlockFields"

type ImageBlock = Extract<MessageBlock, { type: "image" }>

/** A picture from the computer, kept in the media library. */
export function ImageField({
  block,
  onChange,
}: {
  block: ImageBlock
  onChange: (block: ImageBlock) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function upload(file: File | undefined) {
    if (!file) return
    setBusy(true)
    const image = await uploadEditorImage(file)
    setBusy(false)
    if (image) onChange({ ...block, src: image.src, alt: block.alt || (image.alt ?? "") })
  }
  return (
    <>
      <div className="flex items-center gap-3">
        {block.src ? (
          <img
            src={block.src}
            alt=""
            className="size-16 shrink-0 rounded-md border border-border object-cover"
          />
        ) : null}
        <input
          ref={input}
          type="file"
          accept={IMAGE_ACCEPT}
          aria-label={m.block_image()}
          className="hidden"
          onChange={(event) => {
            void upload(event.target.files?.[0])
            event.target.value = ""
          }}
        />
        <Button
          type="button"
          size="small"
          variant="secondary"
          isLoading={busy}
          onClick={() => input.current?.click()}
        >
          {block.src ? m.block_other_image() : m.upload_image()}
        </Button>
      </div>
      <TextField
        label={m.block_alt()}
        value={block.alt}
        maxLength={200}
        onChange={(alt) => onChange({ ...block, alt })}
      />
      <TextField
        label={m.block_link()}
        value={block.url}
        maxLength={2000}
        placeholder={m.optional()}
        hint={m.block_link_hint()}
        onChange={(url) => onChange({ ...block, url })}
      />
    </>
  )
}
