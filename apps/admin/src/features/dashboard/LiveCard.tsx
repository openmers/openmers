import { Container, Heading, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

export const LIVE_REFRESH_MS = 30_000

/** Who is in the shop now; asks again every half minute while the tab is open. */
export function LiveCard() {
  const { data } = useQuery({
    ...rpc.admin.reports.live.queryOptions({ input: {} }),
    refetchInterval: LIVE_REFRESH_MS,
  })
  if (!data) return null
  const counts = [
    [m.in_the_shop_now(), data.visitors],
    [m.with_a_full_cart(), data.cart],
    [m.in_the_checkout(), data.checkout],
    [m.just_ordered(), data.ordered],
  ] as const
  return (
    <Container className="flex flex-col gap-4">
      <Heading level="h2">{m.right_now()}</Heading>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {counts.map(([label, count]) => (
          <div key={label} className="flex flex-col gap-1">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-xl font-medium tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
      {data.pages.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {data.pages.map(({ path, visitors }) => (
            <li key={path} className="flex justify-between gap-3">
              <Text size="small" className="truncate">
                {path}
              </Text>
              <Text size="small" className="tabular-nums text-muted-foreground">
                {visitors}
              </Text>
            </li>
          ))}
        </ul>
      ) : null}
      {data.countries.length > 0 ? (
        <Text size="small" className="text-muted-foreground">
          {data.countries.map(({ country, visitors }) => `${country} ${visitors}`).join(", ")}
        </Text>
      ) : null}
    </Container>
  )
}
