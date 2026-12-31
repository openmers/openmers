import { Alert, Button, Container, toast } from "@openmers/ui"
import { Send, Undo2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { RichTextEditor } from "../../components/RichTextEditor"
import { SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { messageFields, toParagraphs } from "./messageFields"
import { OrderButtonsPicture } from "./OrderButtonsPicture"
import type { TelegramStatus } from "./TelegramPage"

/** What the message about a new order says, and whether it can change the order. */
export function MessageForm({ status, canWrite }: { status: TelegramStatus; canWrite: boolean }) {
  const queryClient = useQueryClient()
  // The editor starts anew when its fields are another list.
  const [fields] = useState(messageFields)
  const saved = toParagraphs(status.template)
  const standard = toParagraphs(status.defaultTemplate)
  const [template, setTemplate] = useState(saved)
  const save = useMutation({
    mutationFn: rpc.admin.telegram.update,
    onSuccess: () => {
      toast.success(m.tg_saved())
      return queryClient.invalidateQueries({ queryKey: rpc.admin.telegram.key() })
    },
  })
  const test = useMutation({
    mutationFn: () => rpc.admin.telegram.sendTest({ template }),
    onSuccess: () => toast.success(m.tg_test_sent()),
  })
  const error = save.error ?? test.error
  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate({ template })
  }
  return (
    <>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <RichTextEditor
          marksOnly
          aria-label={m.tg_text()}
          value={template}
          onChange={setTemplate}
          disabled={!canWrite}
          variables={fields}
          variablesHint={m.tg_fields_hint()}
        />
        {error ? <Alert variant="error">{toApiError(error).message}</Alert> : null}
        {canWrite ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="transparent"
              disabled={template === standard}
              onClick={() => setTemplate(standard)}
            >
              <Undo2 aria-hidden />
              {m.reset_to_default()}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={status.chats.length === 0}
              isLoading={test.isPending}
              onClick={() => test.mutate()}
            >
              <Send aria-hidden />
              {m.tg_send_test()}
            </Button>
            <Button type="submit" disabled={template === saved} isLoading={save.isPending}>
              {m.save()}
            </Button>
          </div>
        ) : null}
      </form>
      <Container className="flex flex-col gap-4">
        <SwitchRow
          label={m.tg_buttons()}
          hint={m.tg_buttons_hint()}
          checked={status.orderButtons}
          disabled={!canWrite || save.isPending}
          onChange={(orderButtons) => save.mutate({ orderButtons })}
        />
        <OrderButtonsPicture />
        <ul className="flex list-disc flex-col gap-1 ps-5 text-sm text-muted-foreground">
          <li>{m.tg_note_new()}</li>
          <li>{m.tg_note_mail()}</li>
          <li>{m.tg_note_cancel()}</li>
          <li>{m.tg_note_who()}</li>
        </ul>
      </Container>
    </>
  )
}
