import {
  Alert,
  Container,
  Heading,
  Hint,
  Skeleton,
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
import { changeLabel, percentChange } from "./reportMath"

const share = (part: number, all: number) =>
  all === 0 ? "—" : `${((part / all) * 100).toFixed(1)}%`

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
            <TableHeaderCell className="text-right">Visitors</TableHeaderCell>
            <TableHeaderCell className="text-right">Ordered</TableHeaderCell>
            <TableHeaderCell className="text-right">Conversion</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ name, visitors, ordered }) => (
            <TableRow key={name}>
              <TableCell>{name}</TableCell>
              <TableCell className="text-right tabular-nums">{visitors}</TableCell>
              <TableCell className="text-right tabular-nums">{ordered}</TableCell>
              <TableCell className="text-right tabular-nums">{share(ordered, visitors)}</TableCell>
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
        ["Visitors", data.current.visitors],
        ["Opened a product", data.current.product],
        ["Filled the cart", data.current.cart],
        ["Reached the checkout", data.current.checkout],
        ["Ordered", data.current.ordered],
      ] as const)
    : []
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h2">Visitors and conversion</Heading>
        <Text size="small" className="text-muted-foreground">
          Counted without cookies: the same person on another day counts again.
          {change ? ` Visitors: ${change} vs previous.` : null}
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error" role="alert">
          {toApiError(query.error).message}
        </Alert>
      ) : !data ? (
        <Skeleton className="h-32 w-full" />
      ) : all === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No visitors in this period.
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
            label="Came from"
            rows={data.sources.map(({ source, ...row }) => ({ ...row, name: source || "Direct" }))}
          />
          {data.campaigns.length > 0 ? (
            <Origins
              label="Campaign link"
              rows={data.campaigns.map(({ campaign, ...row }) => ({ ...row, name: campaign }))}
            />
          ) : (
            <Hint>
              Add ?utm_source=newsletter&utm_campaign=spring to a link to see here what it brought.
            </Hint>
          )}
        </>
      )}
    </Container>
  )
}
