import {
  TELEGRAM_FIELDS,
  TELEGRAM_TEMPLATE_MAX,
  type TelegramField,
} from "@openmers/contract/telegramFields"
import { Alert, Button, Container, Label, Textarea, toast } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useRef, useState } from "react"
import { SwitchRow } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { TelegramStatus } from "./TelegramPage"

const NAMES: Record<TelegramField, () => string> = {
  order_number: m.tg_f_order_number,
  products: m.tg_f_products,
  total: m.tg_f_total,
  payment: m.tg_f_payment,
  shipping: m.tg_f_shipping,
  customer: m.tg_f_customer,
  email: m.tg_f_email,
  phone: m.tg_f_phone,
  address: m.tg_f_address,
  note: m.tg_f_note,
  shop: m.tg_f_shop,
}

/** What the message about a new order says, and whether it can change the order. */
export function MessageForm({ status, canWrite }: { status: TelegramStatus; canWrite: boolean }) {
  const queryClient = useQueryClient()
  const field = useRef<HTMLTextAreaElement>(null)
  const [template, setTemplate] = useState(status.template)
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
  function insert(name: TelegramField) {
    const box = field.current
    if (!box) return
    box.setRangeText(`{{${name}}}`, box.selectionStart, box.selectionEnd, "end")
    setTemplate(box.value)
    box.focus()
  }
  return (
    <>
      <Container>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="telegram-text">{m.tg_text()}</Label>
            <Textarea
              ref={field}
              id="telegram-text"
              rows={13}
              maxLength={TELEGRAM_TEMPLATE_MAX}
              readOnly={!canWrite}
              value={template}
              onChange={(event) => setTemplate(event.target.value)}
            />
          </div>
          {canWrite ? (
            <>
              <fieldset className="flex flex-wrap gap-1.5">
                <legend className="mb-2 text-sm text-muted-foreground">
                  {m.add_a_dynamic_field()}
                </legend>
                {TELEGRAM_FIELDS.map((name) => (
                  <Button
                    key={name}
                    type="button"
                    size="small"
                    variant="secondary"
                    onClick={() => insert(name)}
                  >
                    <Plus aria-hidden />
                    {NAMES[name]()}
                  </Button>
                ))}
              </fieldset>
              {error ? <Alert variant="error">{toApiError(error).message}</Alert> : null}
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="transparent"
                  disabled={template === status.defaultTemplate}
                  onClick={() => setTemplate(status.defaultTemplate)}
                >
                  {m.reset_to_default()}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={status.chats.length === 0}
                  isLoading={test.isPending}
                  onClick={() => test.mutate()}
                >
                  {m.tg_send_test()}
                </Button>
                <Button
                  type="submit"
                  disabled={template === status.template}
                  isLoading={save.isPending}
                >
                  {m.save()}
                </Button>
              </div>
            </>
          ) : null}
        </form>
      </Container>
      <Container>
        <SwitchRow
          label={m.tg_buttons()}
          hint={m.tg_buttons_hint()}
          checked={status.orderButtons}
          disabled={!canWrite || save.isPending}
          onChange={(orderButtons) => save.mutate({ orderButtons })}
        />
      </Container>
    </>
  )
}
