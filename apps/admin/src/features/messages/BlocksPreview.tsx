import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { Alert, cn, Skeleton } from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { rowCardClass } from "../../components/LinkRows"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useDebouncedValue } from "../../lib/useDebouncedValue"
import { m } from "../../paraglide/messages.js"

/** The message as it would arrive, with the shop's logo and address around it. */
export function BlocksPreview({ blocks, subject }: { blocks: MessageBlock[]; subject: string }) {
  const shown = useDebouncedValue(JSON.stringify(blocks), 400)
  const mail = useQuery({
    ...rpc.admin.messageTemplates.render.queryOptions({
      input: { blocks: JSON.parse(shown) as MessageBlock[] },
    }),
    placeholderData: keepPreviousData,
  })
  return (
    <section aria-label={m.e_mail_preview()} className={cn(rowCardClass, "flex flex-col")}>
      <p className="truncate border-b border-border px-4 py-3 text-sm font-medium">
        {subject.trim() || m.no_subject_yet()}
      </p>
      {mail.error ? (
        <Alert variant="error" className="m-3">
          {toApiError(mail.error).message}
        </Alert>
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
