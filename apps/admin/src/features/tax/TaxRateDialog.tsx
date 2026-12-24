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
import { m } from "../../paraglide/messages.js"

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
    return { error: m.enter_a_rate_like_19_or_5_5() }
  }
  const [whole = "", fraction = ""] = normalized.split(".")
  if (fraction.replace(/0+$/, "").length > 2) {
    return { error: m.use_at_most_2_decimal_places() }
  }
  const rateBp = Number(whole + fraction.padEnd(2, "0").slice(0, 2))
  if (!Number.isSafeInteger(rateBp) || rateBp > 10000) {
    return { error: m.enter_a_rate_between_0_and_100() }
  }
  return { rateBp }
}

const changeMessages = {
  created: m.tax_rate_created(),
  updated: m.tax_rate_saved(),
  deleted: m.tax_rate_cleared(),
  unchanged: m.tax_rate_unchanged(),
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
            {m.edit_rate_2({ zoneName: target.zoneName, categoryName: target.categoryName })}
          </FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <FocusModalDescription>
            {m.set_the_tax_rate_for_set_0_to({
              zoneName: target.zoneName,
              categoryName: target.categoryName,
            })}
          </FocusModalDescription>
          <form id="tax-rate-form" className="flex flex-col gap-2" onSubmit={submit} noValidate>
            <Label htmlFor="tax-rate-percent">{m.rate_2()}</Label>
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
              <Hint>{m.percent_e_g_19_or_5_5()}</Hint>
            )}
          </form>
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              {m.cancel()}
            </Button>
          </FocusModalClose>
          <Button
            type="button"
            variant="secondary"
            disabled={save.isPending}
            onClick={() => save.mutate(null)}
          >
            {m.clear_rate()}
          </Button>
          <Button type="submit" form="tax-rate-form" isLoading={save.isPending}>
            {m.save()}
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
