import { Input, Label, Textarea } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

/** Whom a new gift card is mailed to, and what the shop adds to it. */
export function GiftCardRecipient({
  email,
  message,
  disabled,
  onEmail,
  onMessage,
}: {
  email: string
  message: string
  disabled: boolean
  onEmail: (value: string) => void
  onMessage: (value: string) => void
}) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor="gift-card-email">{m.e_mail_it_to_optional()}</Label>
        <Input
          id="gift-card-email"
          type="email"
          maxLength={254}
          value={email}
          disabled={disabled}
          onChange={(event) => onEmail(event.target.value)}
        />
      </div>
      {email.trim() ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="gift-card-message">{m.message_in_the_mail_optional()}</Label>
          <Textarea
            id="gift-card-message"
            rows={3}
            maxLength={1000}
            value={message}
            disabled={disabled}
            onChange={(event) => onMessage(event.target.value)}
          />
        </div>
      ) : null}
    </>
  )
}
