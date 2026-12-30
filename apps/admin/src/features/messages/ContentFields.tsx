import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { Container } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { TextField } from "./BlockFields"
import { BlockList, type EditedBlock, edited } from "./BlockList"
import { ChannelField, type MessageChannel } from "./ChannelField"

export type SavedContent = {
  channel: MessageChannel
  subject: string
  previewText: string
  blocks: MessageBlock[]
}
/** What a message says while it is edited. */
export type Content = Omit<SavedContent, "blocks"> & { parts: EditedBlock[] }

export const contentOf = ({ channel, subject, previewText, blocks }: SavedContent): Content => ({
  channel,
  subject,
  previewText,
  parts: blocks.map(edited),
})
export const savedOf = ({ channel, subject, previewText, parts }: Content): SavedContent => ({
  channel,
  subject,
  previewText,
  blocks: parts.map(({ block }) => block),
})

/** The way it is sent, subject, preview text and the parts of a message. */
export function ContentFields({
  value,
  without,
  sameChannel,
  onChange,
}: {
  value: Content
  /** A part that makes no sense here. */
  without?: MessageBlock["type"]
  /** It was saved for this way and stays with it. */
  sameChannel?: boolean
  onChange: (value: Content) => void
}) {
  const mail = value.channel === "email"
  return (
    <>
      {mail || !sameChannel ? (
        <Container className="flex flex-col gap-4">
          {sameChannel ? null : (
            <ChannelField
              value={value.channel}
              onChange={(channel) => onChange({ ...value, channel })}
            />
          )}
          {mail ? (
            <>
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
            </>
          ) : null}
        </Container>
      ) : null}
      <BlockList
        value={value.parts}
        without={without}
        onChange={(parts) => onChange({ ...value, parts })}
      />
    </>
  )
}
