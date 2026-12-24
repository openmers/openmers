import { Input, Label, Textarea } from "@openmers/ui"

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
        <Label htmlFor="gift-card-email">E-mail it to (optional)</Label>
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
          <Label htmlFor="gift-card-message">Message in the mail (optional)</Label>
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
