import {
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { toApiError } from "../../lib/apiError"
import { serverText } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import { TextField } from "./BlockFields"
import type { MessageChannel } from "./ChannelField"

const SENT = {
  email: m.test_sent_to_your_own_address(),
  whatsapp: m.wa_test_sent(),
  telegram: m.tg_test_sent(),
}

/** Sends the saved message to oneself: a mail to the own address, WhatsApp to a number typed here,
 * Telegram to the tester chosen in its settings. */
export function TestSendButton({
  channel,
  disabled,
  send,
}: {
  channel: MessageChannel
  /** There are changes that were not saved. */
  disabled: boolean
  send: (phone?: string) => Promise<{ status: "sent" | "failed"; error?: string }>
}) {
  const [open, setOpen] = useState(false)
  const [phone, setPhone] = useState("")
  const number = phone.replace(/[\s().-]/g, "")
  const test = useMutation({
    mutationFn: () => send(channel === "whatsapp" ? number : undefined),
    onSuccess: ({ status, error = "" }) => {
      if (status === "failed")
        return void toast.error(serverText(error) ?? (error || m.the_test_could_not_be_sent()))
      setOpen(false)
      toast.success(SENT[channel])
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        disabled={disabled}
        title={disabled ? m.save_your_changes_first() : undefined}
        isLoading={test.isPending}
        onClick={() => (channel === "whatsapp" ? setOpen(true) : test.mutate())}
      >
        {m.send_me_a_test()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent aria-describedby={undefined}>
          <FocusModalHeader>
            <FocusModalTitle>{m.send_me_a_test()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <TextField
              label={m.wa_your_number()}
              value={phone}
              maxLength={30}
              placeholder="+90 555 111 22 33"
              hint={m.wa_number_hint()}
              onChange={setPhone}
            />
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary">
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              isLoading={test.isPending}
              disabled={!/^\+\d{8,15}$/.test(number)}
              onClick={() => test.mutate()}
            >
              {m.send()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
