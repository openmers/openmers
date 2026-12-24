import {
  Alert,
  Container,
  Heading,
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

function Terms({
  label,
  rows,
  empty,
}: {
  label: string
  rows: { term: string; count: number }[]
  empty: string
}) {
  if (rows.length === 0) {
    return (
      <Text size="small" className="text-muted-foreground">
        {empty}
      </Text>
    )
  }
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{label}</TableHeaderCell>
            <TableHeaderCell className="text-right">Searches</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ term, count }) => (
            <TableRow key={term}>
              <TableCell>{term}</TableCell>
              <TableCell className="text-right tabular-nums">{count}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/** What visitors looked for, next to what the shop had no answer to. */
export function SearchesSection({ range }: { range: { from: string; to: string } }) {
  const query = useQuery(rpc.admin.reports.searches.queryOptions({ input: range }))
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level="h2">Searches in the store</Heading>
        <Text size="small" className="text-muted-foreground">
          A search without a result shows what to add, or which word a product name misses.
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error" role="alert">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <Skeleton className="h-32 w-full" />
      ) : query.data.top.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No searches in this period.
        </Text>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Terms
            label="Most searched"
            rows={query.data.top.map(({ term, searches }) => ({ term, count: searches }))}
            empty="No searches in this period."
          />
          <Terms
            label="Found nothing"
            rows={query.data.missed.map(({ term, misses }) => ({ term, count: misses }))}
            empty="Every search found something."
          />
        </div>
      )}
    </Container>
  )
}
