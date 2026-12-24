import {
  Alert,
  Button,
  Container,
  Heading,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { Percent } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"
import { ExternalTaxSection } from "./ExternalTaxSection"
import { TaxRateDialog, type TaxRateTarget } from "./TaxRateDialog"

const regionNames = new Intl.DisplayNames([getLocale()], { type: "region" })
const percentFormat = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 2 })

function percent(rateBp: number): string {
  return `${percentFormat.format(rateBp / 100)}%`
}

function codeLabel(code: string): string {
  const label = code.replaceAll("_", " ")
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** Settings → Tax: current zone rates, plus a one-click country preset that creates or updates them. */
export function TaxPage() {
  const queryClient = useQueryClient()
  const { canGlobal } = usePermissions()
  const canWrite = canGlobal("settings:write")
  const [country, setCountry] = useState("")
  const [editing, setEditing] = useState<TaxRateTarget | null>(null)
  const categories = useQuery(rpc.admin.tax.categories.list.queryOptions({ input: {} }))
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

  const items = (presets.data?.items ?? [])
    .map((item) => ({ ...item, label: regionNames.of(item.country) ?? item.country }))
    .sort((x, y) => x.label.localeCompare(y.label))
  // No default: a stray click must not apply an unintended country's rates.
  const active = country
  const selected = items.find((item) => item.country === active)
  const rows = categories.data?.items ?? []
  const zones = categories.data?.zones ?? []

  function rateOf(zoneId: string, code: string): number | undefined {
    return rows
      .find((category) => category.code === code)
      ?.rates.find((rate) => rate.zoneId === zoneId)?.rateBp
  }

  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h2">{m.tax()}</Heading>
      {canWrite ? null : (
        <Text size="small" className="text-muted-foreground">
          {m.requires_access_to_all_channels()}
        </Text>
      )}
      {categories.error ? (
        <Alert variant="error" className="mx-6">
          {toApiError(categories.error).message}
        </Alert>
      ) : !categories.data ? (
        <Skeleton className="mx-6 h-24" />
      ) : zones.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_tax_zones_yet_apply_a_country_preset()}
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.zone()}</TableHeaderCell>
              {rows.map((category) => (
                <TableHeaderCell key={category.code}>{category.name}</TableHeaderCell>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {zones.map((zone) => (
              <TableRow key={zone.id}>
                <TableCell>{zone.name}</TableCell>
                {rows.map((category) => {
                  const rateBp = rateOf(zone.id, category.code)
                  return (
                    <TableCell key={category.code}>
                      {canWrite ? (
                        <Button
                          type="button"
                          variant="transparent"
                          size="small"
                          className="px-0"
                          aria-label={m.edit_rate({
                            name: zone.name,
                            name2: category.name,
                            rateBp: rateBp === undefined ? m.not_set_2() : percent(rateBp),
                          })}
                          onClick={() =>
                            setEditing({
                              zoneId: zone.id,
                              zoneName: zone.name,
                              categoryCode: category.code,
                              categoryName: category.name,
                              rateBp,
                            })
                          }
                        >
                          {rateBp === undefined ? "—" : percent(rateBp)}
                        </Button>
                      ) : rateBp === undefined ? (
                        "—"
                      ) : (
                        percent(rateBp)
                      )}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className="flex flex-col gap-3">
        <Heading level="h3">{m.apply_country_preset()}</Heading>
        {presets.error ? (
          <Alert variant="error">{toApiError(presets.error).message}</Alert>
        ) : !presets.data ? (
          <Skeleton className="h-10" />
        ) : (
          <>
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
            <Text size="small" className="text-muted-foreground">
              {m.preset_rates_reviewed_check_them_with_your_tax({
                reviewed: presets.data.reviewed,
              })}
            </Text>
          </>
        )}
      </div>
      <ExternalTaxSection />

      {editing ? (
        <TaxRateDialog
          key={`${editing.zoneId}:${editing.categoryCode}`}
          target={editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </Container>
  )
}
