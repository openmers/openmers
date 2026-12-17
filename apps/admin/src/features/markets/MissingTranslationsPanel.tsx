import { Alert, Badge, Heading, Skeleton } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { MarketRow } from "./marketForm"

type Group = {
  count: number
  items: { publicId: string; name: string }[]
}

function GroupView({ title, group }: { title: string; group: Group }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="font-medium">{title}</span>
        <Badge size="2xsmall">{group.count}</Badge>
      </div>
      {group.items.length === 0 ? (
        <span className="text-sm text-muted-foreground">None missing</span>
      ) : (
        <ul className="flex flex-col gap-0.5 text-sm text-muted-foreground">
          {group.items.map((item) => (
            <li key={item.publicId}>
              {item.name || item.publicId}{" "}
              <span className="font-mono text-xs">{item.publicId}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Inline read-only report of missing translations for one market. */
export function MissingTranslationsPanel({ market }: { market: MarketRow }) {
  const query = useQuery({
    ...rpc.admin.markets.missingTranslations.queryOptions({ input: { publicId: market.id } }),
    enabled: true,
  })
  if (query.error) {
    return <Alert variant="error">{toApiError(query.error).message}</Alert>
  }
  if (!query.data) return <Skeleton className="h-24" />
  const report = query.data
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <Heading level="h3">
        Missing translations: {market.name} ({report.lang})
      </Heading>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <GroupView title="Products" group={report.products} />
        <GroupView title="Collections" group={report.collections} />
        <GroupView title="Pages" group={report.pages} />
      </div>
    </div>
  )
}
