import { Alert, cn, Skeleton } from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { rowCardClass } from "../../components/LinkRows"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useDebouncedValue } from "../../lib/useDebouncedValue"
import { m } from "../../paraglide/messages.js"
import { ApprovalBar } from "./ApprovalBar"
import { messageTitle } from "./ChannelField"
import type { SavedContent } from "./ContentFields"
import { SmsPreview } from "./SmsPreview"

/** The message as it would arrive: a mail with the shop's logo and address around it, or a chat bubble. */
export function BlocksPreview({
  content: { channel, subject, blocks },
}: {
  content: Pick<SavedContent, "channel" | "subject" | "blocks">
}) {
  const shown = useDebouncedValue(JSON.stringify({ channel, blocks }), 400)
  const mail = useQuery({
    ...rpc.admin.messageTemplates.render.queryOptions({
      input: JSON.parse(shown) as Pick<SavedContent, "channel" | "blocks">,
    }),
    placeholderData: keepPreviousData,
    // Meta decides within minutes, sometimes within a day.
    refetchInterval: ({ state }) =>
      state.data?.chat?.approval.state === "pending" ? 30_000 : false,
  })
  return (
    <section aria-label={m.wa_preview()} className={cn(rowCardClass, "flex flex-col")}>
      {mail.data?.chat && !mail.error ? (
        <ApprovalBar chat={mail.data.chat} blocks={blocks} stale={mail.isPlaceholderData} />
      ) : null}
      <p className="truncate border-b border-border px-4 py-3 text-sm font-medium">
        {messageTitle({ channel, subject: subject.trim() })}
      </p>
      {mail.error ? (
        <Alert variant="error" className="m-3">
          {toApiError(mail.error).message}
        </Alert>
      ) : mail.data?.chat ? (
        <div className="bg-muted p-4">
          <div className="flex max-w-sm flex-col gap-2 rounded-lg rounded-ss-none bg-background p-2 shadow-sm">
            {mail.data.chat.image ? (
              <img src={mail.data.chat.image} alt="" className="w-full rounded-md" />
            ) : null}
            <p className="whitespace-pre-wrap break-words px-1 text-sm">
              <ChatText text={mail.data.chat.text} />
            </p>
            <p className="px-1 text-xs text-muted-foreground">{mail.data.chat.footer}</p>
            {mail.data.chat.buttons.map((label, index) => (
              <p
                // biome-ignore lint/suspicious/noArrayIndexKey: two buttons may have the same text
                key={index}
                className="border-t border-border pt-2 text-center text-sm font-medium"
              >
                {label}
              </p>
            ))}
          </div>
        </div>
      ) : mail.data?.sms ? (
        <SmsPreview sms={mail.data.sms} />
      ) : mail.data ? (
        <iframe
          title={m.e_mail_preview()}
          sandbox=""
          srcDoc={mail.data.html}
          className="h-160 w-full bg-white"
        />
      ) : (
        <Skeleton className="h-160 w-full" />
      )}
    </section>
  )
}

/** `*bold*` as WhatsApp shows it. */
function ChatText({ text }: { text: string }) {
  return text.split(/\*([^*\n]+)\*/).map((part, index) =>
    // Every second part stood between two stars; the text has no other order than its own.
    // biome-ignore lint/suspicious/noArrayIndexKey: parts of one text
    index % 2 === 1 ? <strong key={index}>{part}</strong> : part,
  )
}
