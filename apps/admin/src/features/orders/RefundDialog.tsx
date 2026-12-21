import {
  Alert,
  Button,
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
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatMoney } from "../../lib/format"
import { toMajorUnits, toMinorUnits } from "../prices/money"

export type RefundTarget = {
  /** `credit`: `id` is the order and the amount returns to the customer's store credit. */
  kind: "payment" | "credit"
  id: string
  remaining: number
}

/** Provider answers other than `settled` are not a finished refund and must not read as one. */
const outcome: Record<string, string> = {
  failed: "The payment provider refused the refund.",
  unknown: "The payment provider did not answer. The refund is checked again automatically.",
  pending: "The refund is still being processed.",
}

/** Full or partial refund of one payment, or of the store credit an order spent. */
export function RefundDialog({
  target,
  currency,
  onClose,
}: {
  target: RefundTarget
  currency: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  // One key per opened dialog: a double click or a retry after a lost reply refunds once.
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [value, setValue] = useState(() => toMajorUnits(target.remaining, currency))
  const [error, setError] = useState<string | null>(null)
  const max = formatMoney(target.remaining, currency)
  const refund = useMutation({
    mutationFn: async (amount: number) => {
      if (target.kind === "credit") {
        await rpc.admin.payments.refundCredit({ order: target.id, amount, idempotencyKey: key })
        return "settled"
      }
      return (await rpc.admin.payments.refund({ id: target.id, amount, idempotencyKey: key })).state
    },
    onSuccess: (state) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
      if (state === "settled") {
        toast.success("Refund recorded")
        onClose()
        return
      }
      setError(outcome[state] ?? `Refund state: ${state}`)
      // A refused refund is final under its key; the next try is a new refund.
      if (state === "failed") setKey(crypto.randomUUID())
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const amount = toMinorUnits(value, currency)
    if (amount === null || amount < 1 || amount > target.remaining) {
      setError(`Enter an amount up to ${max}.`)
      return
    }
    setError(null)
    refund.mutate(amount)
  }

  return (
    <FocusModal open onOpenChange={(open) => (open ? undefined : onClose())}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>
            {target.kind === "credit" ? "Return store credit" : "Refund payment"}
          </FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          <FocusModalDescription>
            {target.kind === "credit"
              ? "The amount goes back to the customer's store credit balance."
              : "The amount goes back through the payment provider. For cash, transfers and other manual methods, pay it back yourself; this records it."}
          </FocusModalDescription>
          <form
            id="refund-form"
            className="flex max-w-xs flex-col gap-2"
            onSubmit={submit}
            noValidate
          >
            <Label htmlFor="refund-amount">Amount ({currency})</Label>
            <Input
              id="refund-amount"
              inputMode="decimal"
              maxLength={16}
              autoFocus
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
            <Hint>Up to {max}.</Hint>
          </form>
          {error ? <Alert variant="error">{error}</Alert> : null}
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={refund.isPending}>
              Cancel
            </Button>
          </FocusModalClose>
          <Button type="submit" form="refund-form" isLoading={refund.isPending}>
            Refund
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
