import { Alert, Badge, Heading, SkeletonCard } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { MarketRow } from "./marketForm"

type Group = {
  count: number
  items: { publicId: string; name: string }[]
}

const linkClass = "hover:text-foreground hover:underline"

function GroupView({
  title,
  group,
  link,
}: {
  title: string
  group: Group
  link: (item: Group["items"][number]) => ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <span className="font-medium">{title}</span>
        <Badge>{group.count}</Badge>
      </div>
      {group.items.length === 0 ? (
        <span className="text-sm text-muted-foreground">{m.none_missing()}</span>
      ) : (
        <ul className="flex flex-col gap-0.5 text-sm text-muted-foreground">
          {group.items.map((item) => (
            <li key={item.publicId}>
              {link(item)} <span className="font-mono text-xs">{item.publicId}</span>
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
  if (!query.data) return <SkeletonCard className="h-24" />
  const report = query.data
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <Heading level="h3">
        {m.missing_translations_2({ name: market.name, lang: report.lang })}
      </Heading>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <GroupView
          title={m.products()}
          group={report.products}
          link={(item) => (
            <Link
              to="/products/$productId"
              params={{ productId: item.publicId }}
              className={linkClass}
            >
              {item.name || item.publicId}
            </Link>
          )}
        />
        <GroupView
          title={m.collections()}
          group={report.collections}
          link={(item) => (
            <Link
              to="/collections/$collectionId"
              params={{ collectionId: item.publicId }}
              className={linkClass}
            >
              {item.name || item.publicId}
            </Link>
          )}
        />
        <GroupView
          title={m.pages()}
          group={report.pages}
          link={(item) => (
            <Link to="/pages/$pageId" params={{ pageId: item.publicId }} className={linkClass}>
              {item.name || item.publicId}
            </Link>
          )}
        />
      </div>
    </div>
  )
}
