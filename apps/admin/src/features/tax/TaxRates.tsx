import {
  Alert,
  Container,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@openmers/ui"
import { Percent } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { EmptyCard } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { percent } from "./percent"

/** The rate of every tax category in every zone; a rate opens its own page. */
export function TaxRates({ canWrite }: { canWrite: boolean }) {
  const categories = useQuery(rpc.admin.tax.categories.list.queryOptions({ input: {} }))
  if (categories.error) {
    return <Alert variant="error">{toApiError(categories.error).message}</Alert>
  }
  if (!categories.data) return <SkeletonCard className="h-24" />
  const { items: rows, zones } = categories.data
  if (zones.length === 0)
    return (
      <EmptyCard icon={Percent} title={m.no_tax_zones_yet()} description={m.no_tax_zones_hint()} />
    )

  function rateOf(zoneId: string, code: string): number | undefined {
    return rows
      .find((category) => category.code === code)
      ?.rates.find((rate) => rate.zoneId === zoneId)?.rateBp
  }

  return (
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
                      <Link
                        to="/settings/tax/$zoneId/$categoryCode"
                        params={{ zoneId: zone.id, categoryCode: category.code }}
                        className="text-link hover:underline"
                        aria-label={m.edit_rate({
                          name: zone.name,
                          name2: category.name,
                          rateBp: rateBp === undefined ? m.not_set_2() : percent(rateBp),
                        })}
                      >
                        {rateBp === undefined ? "—" : percent(rateBp)}
                      </Link>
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
  )
}
