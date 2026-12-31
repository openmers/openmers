import {
  Alert,
  Container,
  Heading,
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
import { m } from "../../paraglide/messages.js"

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
            <TableHeaderCell className="text-end">{m.searches()}</TableHeaderCell>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ term, count }) => (
            <TableRow key={term}>
              <TableCell>{term}</TableCell>
              <TableCell className="text-end tabular-nums">{count}</TableCell>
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
        <Heading level="h2">{m.searches_in_the_store()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.a_search_without_a_result_shows_what_to()}
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error" role="alert">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-32" />
      ) : query.data.top.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_searches_in_this_period()}
        </Text>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Terms
            label={m.most_searched()}
            rows={query.data.top.map(({ term, searches }) => ({ term, count: searches }))}
            empty={m.no_searches_in_this_period()}
          />
          <Terms
            label={m.found_nothing()}
            rows={query.data.missed.map(({ term, misses }) => ({ term, count: misses }))}
            empty={m.every_search_found_something()}
          />
        </div>
      )}
    </Container>
  )
}
