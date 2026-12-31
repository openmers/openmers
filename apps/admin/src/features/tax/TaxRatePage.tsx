import { Alert, Button, Hint, Input, Label, SkeletonCard, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"

type RateProps = {
  zone: { id: string; name: string }
  category: { code: string; name: string }
  saved: number | undefined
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

/** The rate of one tax category in one zone, for every customer group. */
export function TaxRatePage({ zoneId, categoryCode }: { zoneId: string; categoryCode: string }) {
  const canWrite = usePermissions().canGlobal("settings:write")
  const query = useQuery(rpc.admin.tax.categories.list.queryOptions({ input: {} }))
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  const zone = query.data.zones.find(({ id }) => id === zoneId)
  const category = query.data.items.find(({ code }) => code === categoryCode)
  if (!zone || !category || !canWrite) return <NotFound />
  const saved = category.rates.find((rate) => rate.zoneId === zoneId)?.rateBp
  return (
    <RateForm key={`${zoneId}:${categoryCode}`} zone={zone} category={category} saved={saved} />
  )
}

function RateForm({ zone, category, saved }: RateProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const start = rateInput(saved)
  const [value, setValue] = useState(start)
  const [error, setError] = useState<string | null>(null)
  const save = useMutation({
    mutationFn: (rateBp: number | null) =>
      rpc.admin.tax.rates.set({
        zoneId: zone.id,
        categoryCode: category.code,
        rateBp,
      }),
    onSuccess: (result) => {
      toast.success(changeMessages[result.change])
      void queryClient.invalidateQueries({ queryKey: rpc.admin.tax.categories.key() })
      void navigate({ to: "/settings/tax", ignoreBlocker: true })
    },
    onError: (failure) => toast.error(toApiError(failure).message),
  })

  function submit() {
    const parsed = parseRateBp(value)
    if ("error" in parsed) {
      setError(parsed.error)
      return
    }
    setError(null)
    save.mutate(parsed.rateBp)
  }

  return (
    <SettingsForm
      title={m.edit_rate_2({ zoneName: zone.name, categoryName: category.name })}
      hint={m.set_the_tax_rate_for_set_0_to({ zoneName: zone.name, categoryName: category.name })}
      closeTo="/settings/tax"
      canSave
      dirty={value !== start}
      isPending={save.isPending}
      onSave={submit}
      extra={
        saved === undefined ? null : (
          <Button type="button" variant="secondary" onClick={() => save.mutate(null)}>
            {m.clear_rate()}
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor="tax-rate-percent">{m.rate_2()}</Label>
        <Input
          id="tax-rate-percent"
          inputMode="decimal"
          maxLength={6}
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
      </div>
    </SettingsForm>
  )
}
