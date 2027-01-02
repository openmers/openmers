import {
  Alert,
  Container,
  Heading,
  Hint,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatPercent } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { changeLabel, percentChange } from "./reportMath"

const share = (part: number, all: number) => (all === 0 ? "—" : formatPercent((part / all) * 100))

/** Visitors and orders by where they came from. */
function Origins({
  label,
  rows,
}: {
  label: string
  rows: { name: string; visitors: number; ordered: number }[]
}) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{label}</TableHeaderCell>
            <TableHeaderCell className="text-end">{m.visitors()}</TableHeaderCell>
            <TableHeaderCell className="text-end">{m.ordered()}</TableHeaderCell>
            <TableHeaderCell className="text-end">{m.conversion()}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ name, visitors, ordered }) => (
            <TableRow key={name}>
              <TableCell>{name}</TableCell>
              <TableCell className="text-end tabular-nums">{visitors}</TableCell>
              <TableCell className="text-end tabular-nums">{ordered}</TableCell>
              <TableCell className="text-end tabular-nums">{share(ordered, visitors)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/** How many people came, how far they got and where they came from. */
export function VisitsSection({ range }: { range: { from: string; to: string } }) {
  const query = useQuery(rpc.admin.reports.visits.queryOptions({ input: range }))
  const data = query.data
  const all = data?.current.visitors ?? 0
  const change = data ? changeLabel(percentChange(all, data.previous.visitors)) : null
  const steps = data
    ? ([
        [m.visitors(), data.current.visitors],
        [m.opened_a_product(), data.current.product],
        [m.filled_the_cart(), data.current.cart],
        [m.reached_the_checkout(), data.current.checkout],
        [m.ordered(), data.current.ordered],
      ] as const)
    : []
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.visitors_and_conversion()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.counted_without_cookies_the_same_person_on_another({
            detail: change ? m.visitors_vs_previous({ change }) : "",
          })}
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error" role="alert">
          {toApiError(query.error).message}
        </Alert>
      ) : !data ? (
        <SkeletonCard className="h-32" />
      ) : all === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_visitors_in_this_period()}
        </Text>
      ) : (
        <>
          <ol className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {steps.map(([label, count]) => (
              <li key={label} className="flex flex-col gap-1 rounded-lg border bg-background p-4">
                <Text size="small" className="text-muted-foreground">
                  {label}
                </Text>
                <Text weight="plus" className="text-xl tabular-nums">
                  {count}
                </Text>
                <Text size="small" className="text-muted-foreground">
                  {share(count, all)}
                </Text>
              </li>
            ))}
          </ol>
          <Origins
            label={m.came_from()}
            rows={data.sources.map(({ source, ...row }) => ({
              ...row,
              name: source || m.direct(),
            }))}
          />
          {data.campaigns.length > 0 ? (
            <Origins
              label={m.campaign_link()}
              rows={data.campaigns.map(({ campaign, ...row }) => ({ ...row, name: campaign }))}
            />
          ) : (
            <Hint>{m.add_utm_source_newsletter_utm_campaign_spring_to()}</Hint>
          )}
        </>
      )}
    </Container>
  )
}
