import {
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { Mail, MessageCircle, MessageSquareText } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { useId } from "react"
import { OptionIcon } from "../../components/OptionIcon"
import { m } from "../../paraglide/messages.js"
import type { SavedContent } from "./ContentFields"
import { useStarts } from "./starts"

export type MessageChannel = SavedContent["channel"]

/** What a message is called in lists: its subject, or the way it goes. */
export const messageTitle = ({ channel, subject }: Pick<SavedContent, "channel" | "subject">) =>
  channel === "email"
    ? subject || m.no_subject_yet()
    : channel === "sms"
      ? m.sms_message()
      : m.wa_message()

export const CHANNEL_ICONS = { email: Mail, whatsapp: MessageCircle, sms: MessageSquareText }

/** Whether a message goes out by e-mail, on WhatsApp or by SMS. */
export function ChannelField({
  value,
  onChange,
}: {
  value: MessageChannel
  onChange: (value: MessageChannel) => void
}) {
  const id = useId()
  const { whatsapp, sms } = useStarts()
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{m.wa_channel()}</Label>
      <Select value={value} onValueChange={(next) => onChange(next as MessageChannel)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="email">
            <OptionIcon of="email" />
            {m.wa_by_email()}
          </SelectItem>
          <SelectItem value="whatsapp" disabled={!whatsapp}>
            <OptionIcon of="whatsapp" />
            WhatsApp
          </SelectItem>
          <SelectItem value="sms" disabled={!sms}>
            <OptionIcon of="sms" />
            SMS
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
      {sms ? null : (
        <Hint>
          <Link to="/settings/apps/store" className="underline underline-offset-4">
            {m.sms_connect_first()}
          </Link>
        </Hint>
      )}
    </div>
  )
}
