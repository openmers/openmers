import { Heading, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

type Usage = Awaited<ReturnType<typeof rpc.admin.media.usage>>["items"][number]

const KIND: Record<Usage["kind"], string> = {
  product: "Product",
  variant: "Variant",
  collection: "Collection",
  page: "Page",
  post: "Blog post",
  entry: "Content entry",
  digital: "Digital file of",
  logo: "Logo",
  email: "E-mail",
  app: "App",
}

function UsageLabel({ item: { kind, id, label } }: { item: Usage }) {
  const look = "text-foreground underline"
  switch (kind) {
    case "product":
    case "variant":
    case "digital":
      return (
        <Link to="/products/$productId" params={{ productId: id }} className={look}>
          {label}
        </Link>
      )
    case "collection":
      return (
        <Link to="/collections/$collectionId" params={{ collectionId: id }} className={look}>
          {label}
        </Link>
      )
    case "page":
      return (
        <Link to="/pages/$pageId" params={{ pageId: id }} className={look}>
          {label}
        </Link>
      )
    case "post":
      return (
        <Link to="/blog/$postId" params={{ postId: id }} className={look}>
          {label}
        </Link>
      )
    default:
      return <>{label}</>
  }
}

/** The records that show the file, so a merchant knows what a change or delete touches. */
export function MediaUsageList({ id }: { id: string }) {
  const query = useQuery(rpc.admin.media.usage.queryOptions({ input: { id } }))
  const items = query.data?.items ?? []
  return (
    <section className="flex flex-col gap-2">
      <Heading level="h3">Used in</Heading>
      {query.error ? <Text size="small">{toApiError(query.error).message}</Text> : null}
      {query.data && items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          Nothing uses this file.
        </Text>
      ) : null}
      <ul className="flex flex-col divide-y">
        {items.map((item) => (
          <li key={`${item.kind}-${item.id}-${item.label}`} className="py-2">
            <Text size="small">
              <span className="text-muted-foreground">{KIND[item.kind]}</span>{" "}
              <UsageLabel item={item} />
            </Text>
          </li>
        ))}
      </ul>
    </section>
  )
}
