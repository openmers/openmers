import {
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { useId } from "react"
import { m } from "../../paraglide/messages.js"
import type { SavedContent } from "./ContentFields"
import { useStarts } from "./starts"

export type MessageChannel = SavedContent["channel"]

/** What a message is called in lists: its subject, or that it is one for WhatsApp. */
export const messageTitle = ({ channel, subject }: Pick<SavedContent, "channel" | "subject">) =>
  channel === "whatsapp" ? m.wa_message() : subject || m.no_subject_yet()

/** Whether a message goes out by e-mail or on WhatsApp. */
export function ChannelField({
  value,
  onChange,
}: {
  value: MessageChannel
  onChange: (value: MessageChannel) => void
}) {
  const id = useId()
  const { whatsapp } = useStarts()
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{m.wa_channel()}</Label>
      <Select value={value} onValueChange={(next) => onChange(next as MessageChannel)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="email">{m.wa_by_email()}</SelectItem>
          <SelectItem value="whatsapp" disabled={!whatsapp}>
            WhatsApp
          </SelectItem>
        </SelectContent>
      </Select>
      {whatsapp ? null : (
        <Hint>
          <Link to="/settings/whatsapp" className="underline underline-offset-4">
            {m.wa_connect_first()}
          </Link>
        </Hint>
      )}
    </div>
  )
}
