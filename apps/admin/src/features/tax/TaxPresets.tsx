import {
  Alert,
  Button,
  Container,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonCard,
  Text,
  toast,
} from "@openmers/ui"
import { Percent } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"
import { percent } from "./percent"

const regionNames = new Intl.DisplayNames([getLocale()], { type: "region" })

function codeLabel(code: string): string {
  const label = code.replaceAll("_", " ")
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** Creates or updates the rates of a country in one click. */
export function TaxPresets({ canWrite }: { canWrite: boolean }) {
  const queryClient = useQueryClient()
  const [country, setCountry] = useState("")
  const presets = useQuery(rpc.admin.tax.presets.list.queryOptions({ input: {} }))

  const apply = useMutation({
    mutationFn: (code: string) => rpc.admin.tax.presets.use({ country: code }),
    onSuccess: (result) => {
      toast.success(
        m.preset_applied_created_updated_unchanged({
          created: result.created,
          updated: result.updated,
          unchanged: result.unchanged,
        }),
      )
      void queryClient.invalidateQueries({ queryKey: rpc.admin.tax.categories.key() })
    },
    onError: (failure) => toast.error(toApiError(failure).message),
  })

  if (presets.error) return <Alert variant="error">{toApiError(presets.error).message}</Alert>
  if (!presets.data) return <SkeletonCard className="h-24" />
  const items = presets.data.items
    .map((item) => ({ ...item, label: regionNames.of(item.country) ?? item.country }))
    .sort((x, y) => x.label.localeCompare(y.label))
  // No default: a stray click must not apply an unintended country's rates.
  const active = country
  const selected = items.find((item) => item.country === active)

  return (
    <SettingsSection
      title={m.apply_country_preset()}
      hint={m.preset_rates_reviewed_check_them_with_your_tax({ reviewed: presets.data.reviewed })}
    >
      <Container className="flex flex-col gap-3">
        <div className="flex max-w-sm flex-col gap-1">
          <Label id="preset-country-label">{m.country_preset()}</Label>
          <Select value={active} onValueChange={setCountry}>
            <SelectTrigger aria-labelledby="preset-country-label">
              <SelectValue placeholder={m.select_a_country()} />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.country} value={item.country}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selected ? (
          <Text size="small">
            {selected.rates
              .map((rate) => `${codeLabel(rate.code)} ${percent(rate.rateBp)}`)
              .join(" · ")}
          </Text>
        ) : null}
        {canWrite ? (
          <Button
            type="button"
            variant="secondary"
            className="w-fit gap-2"
            disabled={!active}
            isLoading={apply.isPending}
            onClick={() => apply.mutate(active)}
          >
            <Percent aria-hidden="true" className="size-4" />
            {m.apply()}
          </Button>
        ) : null}
      </Container>
    </SettingsSection>
  )
}
