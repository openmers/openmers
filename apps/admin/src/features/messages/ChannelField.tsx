import {
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { Mail, MessageCircle, Send } from "@openmers/ui/icons"
import { Link } from "@tanstack/react-router"
import { useId } from "react"
import { m } from "../../paraglide/messages.js"
import type { SavedContent } from "./ContentFields"
import { useStarts } from "./starts"

export type MessageChannel = "email" | "whatsapp" | "telegram"

export const channelIcon = { email: Mail, whatsapp: MessageCircle, telegram: Send }

/** What a message is called in lists: its subject, or what it is sent with. */
export const messageTitle = ({ channel, subject }: Pick<SavedContent, "channel" | "subject">) =>
  channel === "email"
    ? subject || m.no_subject_yet()
    : channel === "whatsapp"
      ? m.wa_message()
      : m.tg_message()

const CHATS = [
  { value: "whatsapp", name: "WhatsApp", to: "/settings/whatsapp", first: m.wa_connect_first() },
  { value: "telegram", name: "Telegram", to: "/settings/telegram", first: m.tg_connect_first() },
] as const

/** Whether a message goes out by e-mail, on WhatsApp or on Telegram. */
export function ChannelField({
  value,
  onChange,
}: {
  value: MessageChannel
  onChange: (value: MessageChannel) => void
}) {
  const id = useId()
  const { connected } = useStarts()
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{m.wa_channel()}</Label>
      <Select value={value} onValueChange={(next) => onChange(next as MessageChannel)}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="email">{m.wa_by_email()}</SelectItem>
          {CHATS.map(({ value: chat, name }) => (
            <SelectItem key={chat} value={chat} disabled={!connected?.[chat]}>
              {name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {CHATS.filter((chat) => connected && !connected[chat.value]).map(
        ({ value: chat, to, first }) => (
          <Hint key={chat}>
            <Link to={to} className="underline underline-offset-4">
              {first}
            </Link>
          </Hint>
        ),
      )}
    </div>
  )
}
