import {
  Alert,
  Button,
  Copy,
  DatePicker,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Hint,
  Input,
  Label,
} from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { CurrencySelect } from "../../components/CurrencySelect"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { storedDay } from "../orders/OrderDateRange"
import { currencyFractionDigits, toMinorUnits } from "../prices/money"
import { GiftCardRecipient } from "./GiftCardRecipient"

export function expiryFromDate(value: string): number | null {
  if (!value) return null
  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month || !day) return null
  return Date.UTC(year, month - 1, day, 23, 59, 59, 999)
}

/** Opens the create dialog, shows the plain code once, then forgets it on close. */
export function CreateGiftCardDialog() {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const shopCurrency = useChannelCurrency()
  const [amount, setAmount] = useState("")
  const [currency, setCurrency] = useState<string | null>(null)
  const [note, setNote] = useState("")
  const [expiresOn, setExpiresOn] = useState("")
  const [email, setEmail] = useState("")
  const [message, setMessage] = useState("")
  const [code, setCode] = useState<string | null>(null)

  const create = useMutation({
    mutationFn: (input: {
      amount: number
      currency: string
      note?: string
      expiresAt: number | null
      sendTo?: { email: string; message?: string }
    }) => rpc.admin.giftCards.create(input),
    onSuccess: (result) => {
      setCode(result.code)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.giftCards.key() })
    },
  })

  function close() {
    setOpen(false)
    setAmount("")
    setCurrency(null)
    setNote("")
    setExpiresOn("")
    setEmail("")
    setMessage("")
    setCode(null)
    create.reset()
  }

  const codeCurrency = currency ?? shopCurrency ?? ""
  const currencyValid = codeCurrency !== ""
  const parsedMinor = toMinorUnits(amount, codeCurrency)
  const amountValid = parsedMinor !== null && parsedMinor > 0
  const digits = currencyFractionDigits(codeCurrency)
  // An untouched field is not a mistake yet; the button waits for it.
  const amountError =
    amountValid || amount.trim() === ""
      ? null
      : digits === 0
        ? m.enter_a_whole_amount_greater_than_0()
        : m.enter_an_amount_greater_than_0_with_at({ digits })
  const currencyError = currencyValid ? null : m.choose_a_currency()
  // The expiry is the end of the picked day in UTC, so the earliest valid day is today's UTC date.
  const today = new Date().toISOString().slice(0, 10)
  const expiryError = expiresOn && expiresOn < today ? m.pick_today_or_a_later_date() : null
  const minor = currencyValid ? parsedMinor : null
  const valid = amountValid && currencyValid && !expiryError

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || minor === null) return
    const trimmedNote = note.trim()
    create.mutate({
      amount: minor,
      currency: codeCurrency,
      ...(trimmedNote ? { note: trimmedNote } : {}),
      expiresAt: expiryFromDate(expiresOn),
      ...(email.trim()
        ? { sendTo: { email: email.trim(), message: message.trim() || undefined } }
        : {}),
    })
  }

  return (
    <>
      <Button size="small" variant="secondary" onClick={() => setOpen(true)}>
        <Plus aria-hidden />
        {m.create_gift_card()}
      </Button>
      <FocusModal open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <FocusModalContent>
          {code ? (
            <>
              <FocusModalHeader>
                <FocusModalTitle>{m.gift_card_created()}</FocusModalTitle>
              </FocusModalHeader>
              <FocusModalBody className="flex flex-col gap-3">
                <Alert variant="warning">{m.this_code_is_shown_only_once_copy_it()}</Alert>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="gift-card-code">{m.gift_card_code()}</Label>
                  <div className="flex items-center gap-2">
                    <Input id="gift-card-code" readOnly value={code} />
                    <Copy content={code} />
                  </div>
                  <Hint>
                    {email.trim()
                      ? m.it_is_on_its_way_to_it_cannot({ email: email.trim() })
                      : m.give_the_code_to_the_customer_it_cannot()}
                  </Hint>
                </div>
              </FocusModalBody>
              <FocusModalFooter>
                <Button type="button" onClick={close}>
                  {m.done()}
                </Button>
              </FocusModalFooter>
            </>
          ) : (
            <form onSubmit={submit} noValidate>
              <FocusModalHeader>
                <FocusModalTitle>{m.create_gift_card()}</FocusModalTitle>
              </FocusModalHeader>
              <FocusModalBody className="flex flex-col gap-3">
                <FocusModalDescription>
                  {m.the_amount_is_added_to_the_customers_store()}
                </FocusModalDescription>
                {create.error ? (
                  <Alert variant="error">{toApiError(create.error).message}</Alert>
                ) : null}
                <div className="flex flex-col gap-1">
                  <Label htmlFor="gift-card-amount">{m.amount()}</Label>
                  <Input
                    id="gift-card-amount"
                    type="number"
                    step="any"
                    min="0"
                    value={amount}
                    disabled={create.isPending}
                    aria-invalid={amountError ? true : undefined}
                    aria-describedby={amountError ? "gift-card-amount-error" : undefined}
                    onChange={(event) => setAmount(event.target.value)}
                  />
                  {amountError ? (
                    <Hint id="gift-card-amount-error" variant="error">
                      {amountError}
                    </Hint>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="gift-card-currency">{m.currency()}</Label>
                  <CurrencySelect
                    id="gift-card-currency"
                    value={codeCurrency}
                    aria-invalid={currencyError ? true : undefined}
                    aria-describedby={currencyError ? "gift-card-currency-error" : undefined}
                    onChange={setCurrency}
                  />
                  {currencyError ? (
                    <Hint id="gift-card-currency-error" variant="error">
                      {currencyError}
                    </Hint>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="gift-card-note">{m.note_optional()}</Label>
                  <Input
                    id="gift-card-note"
                    maxLength={200}
                    value={note}
                    disabled={create.isPending}
                    onChange={(event) => setNote(event.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <Label asChild>
                    <span>{m.expires_optional()}</span>
                  </Label>
                  <DatePicker
                    aria-label={m.expires_optional()}
                    minValue={storedDay(today)}
                    value={storedDay(expiresOn)}
                    disabled={create.isPending}
                    onValueChange={(day) => setExpiresOn(day?.toString() ?? "")}
                  />
                  {expiryError ? (
                    <Hint id="gift-card-expires-error" variant="error">
                      {expiryError}
                    </Hint>
                  ) : null}
                </div>
                <GiftCardRecipient
                  email={email}
                  message={message}
                  disabled={create.isPending}
                  onEmail={setEmail}
                  onMessage={setMessage}
                />
              </FocusModalBody>
              <FocusModalFooter>
                <FocusModalClose asChild>
                  <Button type="button" variant="secondary" disabled={create.isPending}>
                    {m.cancel()}
                  </Button>
                </FocusModalClose>
                <Button type="submit" isLoading={create.isPending} disabled={!valid}>
                  <Plus aria-hidden />
                  {m.create_gift_card()}
                </Button>
              </FocusModalFooter>
            </form>
          )}
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
