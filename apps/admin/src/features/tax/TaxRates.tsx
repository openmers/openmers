import {
  Alert,
  Button,
  Container,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { EmptyCard } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { percent } from "./percent"
import { TaxRateDialog, type TaxRateTarget } from "./TaxRateDialog"

/** The rate of every tax category in every zone; a rate opens its own small form. */
export function TaxRates({ canWrite }: { canWrite: boolean }) {
  const [editing, setEditing] = useState<TaxRateTarget | null>(null)
  const categories = useQuery(rpc.admin.tax.categories.list.queryOptions({ input: {} }))
  if (categories.error) {
    return <Alert variant="error">{toApiError(categories.error).message}</Alert>
  }
  if (!categories.data) return <Skeleton className="h-24" />
  const { items: rows, zones } = categories.data
  if (zones.length === 0)
    return <EmptyCard>{m.no_tax_zones_yet_apply_a_country_preset()}</EmptyCard>

  function rateOf(zoneId: string, code: string): number | undefined {
    return rows
      .find((category) => category.code === code)
      ?.rates.find((rate) => rate.zoneId === zoneId)?.rateBp
  }

  return (
    <>
      <Container className="overflow-x-auto">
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
      </Container>
      {editing ? (
        <TaxRateDialog
          key={`${editing.zoneId}:${editing.categoryCode}`}
          target={editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  )
}
