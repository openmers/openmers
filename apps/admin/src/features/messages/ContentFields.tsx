import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { Container } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { TextField } from "./BlockFields"
import { BlockList, type EditedBlock, edited } from "./BlockList"

export type SavedContent = { subject: string; previewText: string; blocks: MessageBlock[] }
/** What a message says while it is edited. */
export type Content = { subject: string; previewText: string; parts: EditedBlock[] }

export const contentOf = ({ subject, previewText, blocks }: SavedContent): Content => ({
  subject,
  previewText,
  parts: blocks.map(edited),
})
export const savedOf = ({ subject, previewText, parts }: Content): SavedContent => ({
  subject,
  previewText,
  blocks: parts.map(({ block }) => block),
})

/** Subject, preview text and the parts of a message. */
export function ContentFields({
  value,
  without,
  onChange,
}: {
  value: Content
  /** A part that makes no sense here. */
  without?: MessageBlock["type"]
  onChange: (value: Content) => void
}) {
  return (
    <>
      <Container className="flex flex-col gap-4">
        <TextField
          label={m.subject()}
          value={value.subject}
          maxLength={200}
          onChange={(subject) => onChange({ ...value, subject })}
        />
        <TextField
          label={m.aut_preview_text()}
          value={value.previewText}
          maxLength={200}
          placeholder={m.optional()}
          hint={m.aut_preview_text_hint()}
          onChange={(previewText) => onChange({ ...value, previewText })}
        />
      </Container>
      <BlockList
        value={value.parts}
        without={without}
        onChange={(parts) => onChange({ ...value, parts })}
      />
    </>
  )
}
