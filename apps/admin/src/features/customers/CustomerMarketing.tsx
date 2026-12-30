import { Button, Hint, Input, Label, Text, toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useId, useState } from "react"
import { rpc } from "../../lib/api"
import { customerWriteMessage } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import type { Contact } from "./CustomerContact"

type Said = { granted: boolean; reason: string; phone: string }
type Props = { id: string; contact: Contact; canWrite: boolean; onSaved: () => Promise<unknown> }

/** Whether marketing may go out by mail, on WhatsApp and by SMS, and a way to record what was said elsewhere. */
export function CustomerMarketing({ id, contact, ...props }: Props) {
  const { marketing, whatsapp, writesWhatsapp, sms, writesSms, phone } = contact
  return (
    <>
      <Consent
        {...props}
        current={marketing}
        text={{
          yes: m.gets_marketing_emails(),
          no: m.does_not_get_marketing_emails(),
          allow: m.allow_marketing_emails(),
          stop: m.stop_marketing_emails(),
          allowed: m.marketing_emails_allowed(),
          stopped: m.marketing_emails_stopped(),
        }}
        save={({ granted, reason }) => rpc.admin.customers.setMarketing({ id, granted, reason })}
      />
      {whatsapp || writesWhatsapp ? (
        <Consent
          {...props}
          current={whatsapp}
          phone={whatsapp?.phone || (phone ?? "")}
          text={{
            yes: m.wa_gets({ phone: whatsapp?.phone ?? "" }),
            no: m.wa_does_not_get(),
            allow: m.wa_allow(),
            stop: m.wa_stop(),
            allowed: m.wa_allowed(),
            stopped: m.wa_stopped(),
          }}
          save={({ granted, reason, phone }) =>
            rpc.admin.customers.setWhatsapp({
              id,
              granted,
              reason,
              ...(granted ? { phone: phone.replace(/[\s().-]/g, "") } : {}),
            })
          }
        />
      ) : null}
      {sms || writesSms ? (
        <Consent
          {...props}
          current={sms}
          phone={sms?.phone || (phone ?? "")}
          text={{
            yes: m.sms_gets({ phone: sms?.phone ?? "" }),
            no: m.sms_does_not_get(),
            allow: m.sms_allow(),
            stop: m.sms_stop(),
            allowed: m.sms_allowed(),
            stopped: m.sms_stopped(),
          }}
          save={({ granted, reason, phone }) =>
            rpc.admin.customers.setSms({
              id,
              granted,
              reason,
              ...(granted ? { phone: phone.replace(/[\s().-]/g, "") } : {}),
            })
          }
        />
      ) : null}
    </>
  )
}

function Consent({
  current,
  text,
  phone,
  canWrite,
  onSaved,
  save: send,
}: Pick<Props, "canWrite" | "onSaved"> & {
  current: { granted: boolean; createdAt: number } | null
  text: Record<"yes" | "no" | "allow" | "stop" | "allowed" | "stopped", string>
  /** Asks for the number they agreed with, starting from this one. */
  phone?: string
  save: (said: Said) => Promise<unknown>
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const granted = current?.granted ?? false
  const save = useMutation({
    mutationFn: async (said: Said) => {
      await send(said)
      await onSaved()
    },
    onSuccess: (_, said) => {
      toast.success(said.granted ? text.allowed : text.stopped)
      setOpen(false)
    },
    onError: (error) => toast.error(customerWriteMessage(error)),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) ?? "").trim()
    save.mutate({ granted: !granted, reason: field("reason"), phone: field("phone") })
  }

  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <Text size="small">
        {granted ? text.yes : text.no}
        {current ? m.since({ createdAt: formatDate(current.createdAt) }) : ""}
      </Text>
      {canWrite && !open ? (
        <Button
          size="small"
          variant="secondary"
          className="self-start"
          onClick={() => setOpen(true)}
        >
          {granted ? text.stop : text.allow}
        </Button>
      ) : null}
      {open ? (
        <form onSubmit={submit} className="flex flex-col gap-2">
          {phone !== undefined && !granted ? (
            <>
              <Label htmlFor={`${id}-phone`}>{m.phone_they_agreed_with()}</Label>
              <Input
                id={`${id}-phone`}
                name="phone"
                type="tel"
                required
                pattern="\+[0-9 ().\-]{8,25}"
                title={m.wa_number_hint()}
                defaultValue={phone}
                placeholder="+90 555 111 22 33"
              />
            </>
          ) : null}
          <Label htmlFor={`${id}-reason`}>
            {granted ? m.how_did_they_ask_to_stop() : m.how_did_they_agree()}
          </Label>
          <Input
            id={`${id}-reason`}
            name="reason"
            required
            minLength={3}
            maxLength={300}
            autoComplete="off"
            placeholder={m.e_g_signed_the_form_in_the_store()}
          />
          <Hint>
            {granted
              ? m.kept_as_a_record_of_their_request()
              : m.only_when_the_customer_really_agreed_this_is()}
          </Hint>
          <div className="flex gap-2">
            <Button type="submit" size="small" isLoading={save.isPending}>
              {m.save()}
            </Button>
            <Button
              type="button"
              size="small"
              variant="secondary"
              disabled={save.isPending}
              onClick={() => setOpen(false)}
            >
              {m.cancel()}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  )
}
