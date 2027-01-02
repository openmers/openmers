import {
  Button,
  DatePicker,
  FocusModal,
  FocusModalBody,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Label,
  toast,
} from "@openmers/ui"
import { Pencil } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { storedDay } from "../orders/OrderDateRange"
import { expiryFromDate } from "./CreateGiftCardDialog"

type Card = { publicId: string; note: string | null; expiresAt: number | null }

const dayOf = (at: number | null) => (at === null ? "" : new Date(at).toISOString().slice(0, 10))

/** Changes the note and the last day of an unused card. */
export function EditGiftCard({ card }: { card: Card }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState("")
  const [expiresOn, setExpiresOn] = useState("")
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.giftCards.update({
        id: card.publicId,
        note: note.trim() || null,
        ...(expiresOn === dayOf(card.expiresAt) ? {} : { expiresAt: expiryFromDate(expiresOn) }),
      }),
    onSuccess: () => {
      toast.success(m.gift_card_saved())
      setOpen(false)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.giftCards.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function start() {
    setNote(card.note ?? "")
    setExpiresOn(dayOf(card.expiresAt))
    setOpen(true)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate()
  }

  return (
    <>
      <Button type="button" size="small" variant="secondary" onClick={start}>
        <Pencil aria-hidden />
        {m.edit()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent aria-describedby={undefined}>
          <form onSubmit={submit}>
            <FocusModalHeader>
              <FocusModalTitle>{m.edit_gift_card()}</FocusModalTitle>
            </FocusModalHeader>
            <FocusModalBody className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="edit-gift-card-note">{m.note()}</Label>
                <Input
                  id="edit-gift-card-note"
                  maxLength={200}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label asChild>
                  <span>{m.expires()}</span>
                </Label>
                <DatePicker
                  aria-label={m.expires()}
                  value={storedDay(expiresOn)}
                  onValueChange={(day) => setExpiresOn(day?.toString() ?? "")}
                />
              </div>
            </FocusModalBody>
            <FocusModalFooter>
              <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
                {m.cancel()}
              </Button>
              <Button type="submit" isLoading={save.isPending}>
                {m.save()}
              </Button>
            </FocusModalFooter>
          </form>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
