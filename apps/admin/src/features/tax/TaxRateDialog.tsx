import {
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

export type TaxRateTarget = {
  zoneId: string
  zoneName: string
  categoryCode: string
  categoryName: string
  rateBp: number | undefined
}

/** Percent shown in the input: 550 bp → "5.5", 2000 bp → "20". */
function rateInput(rateBp: number | undefined): string {
  return rateBp === undefined ? "" : String(rateBp / 100)
}

export type ParsedRate = { rateBp: number } | { error: string }

/**
 * Parses "19", "5.5" or "2,1" into basis points by joining digits as text, so float math cannot
 * mis-round (1.005 * 100 = 100.49…). More than two decimals is rejected instead of rounded.
 */
export function parseRateBp(value: string): ParsedRate {
  const normalized = value.trim().replaceAll(",", ".")
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) {
    return { error: "Enter a rate like 19 or 5.5." }
  }
  const [whole = "", fraction = ""] = normalized.split(".")
  if (fraction.replace(/0+$/, "").length > 2) {
    return { error: "Use at most 2 decimal places." }
  }
  const rateBp = Number(whole + fraction.padEnd(2, "0").slice(0, 2))
  if (!Number.isSafeInteger(rateBp) || rateBp > 10000) {
    return { error: "Enter a rate between 0 and 100." }
  }
  return { rateBp }
}

const changeMessages = {
  created: "Tax rate created",
  updated: "Tax rate saved",
  deleted: "Tax rate cleared",
  unchanged: "Tax rate unchanged",
} as const

/** Dialog for setting or clearing the customer-group-less rate of one zone and category. */
export function TaxRateDialog({ target, onClose }: { target: TaxRateTarget; onClose: () => void }) {
  const queryClient = useQueryClient()
  const [value, setValue] = useState(() => rateInput(target.rateBp))
  const [error, setError] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: (rateBp: number | null) =>
      rpc.admin.tax.rates.set({
        zoneId: target.zoneId,
        categoryCode: target.categoryCode,
        rateBp,
      }),
    onSuccess: (result) => {
      toast.success(changeMessages[result.change])
      void queryClient.invalidateQueries({ queryKey: rpc.admin.tax.categories.key() })
      onClose()
    },
    onError: (failure) => toast.error(toApiError(failure).message),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = parseRateBp(value)
    if ("error" in parsed) {
      setError(parsed.error)
      return
    }
    setError(null)
    save.mutate(parsed.rateBp)
  }

  return (
    <FocusModal open onOpenChange={(open) => (open ? undefined : onClose())}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>
            Edit {target.zoneName} {target.categoryName} rate
          </FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <FocusModalDescription>
            Set the tax rate for {target.zoneName} · {target.categoryName}. Set 0 to sell without
            tax; Clear rate works only while no product or shipping method uses it.
          </FocusModalDescription>
          <form id="tax-rate-form" className="flex flex-col gap-2" onSubmit={submit} noValidate>
            <Label htmlFor="tax-rate-percent">Rate (%)</Label>
            <Input
              id="tax-rate-percent"
              inputMode="decimal"
              maxLength={6}
              autoFocus
              value={value}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "tax-rate-error" : undefined}
              onChange={(event) => setValue(event.target.value)}
            />
            {error ? (
              <Hint id="tax-rate-error" variant="error">
                {error}
              </Hint>
            ) : (
              <Hint>Percent, e.g. 19 or 5.5.</Hint>
            )}
          </form>
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              Cancel
            </Button>
          </FocusModalClose>
          <Button
            type="button"
            variant="secondary"
            disabled={save.isPending}
            onClick={() => save.mutate(null)}
          >
            Clear rate
          </Button>
          <Button type="submit" form="tax-rate-form" isLoading={save.isPending}>
            Save
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
