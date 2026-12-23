import type { Query, QueryClient } from "@tanstack/react-query"
import { navEntryOf } from "./breadcrumbs"
import { can, canGlobal } from "./permissions"
import { type Read, recordReads, screenReads } from "./screenReads"
import type { Session } from "./session"

/** Answers that came before their screen opened, with the time they came. */
const early = new WeakMap<object, number>()

async function readAhead(queryClient: QueryClient, options: Read) {
  await queryClient.prefetchQuery(options)
  const query = queryClient.getQueryCache().find({ queryKey: options.queryKey, exact: true })
  if (query?.state.data !== undefined && query.getObserversCount() === 0)
    early.set(query, query.state.dataUpdatedAt)
}

/** Default `staleTime`: nothing is kept fresh, but a screen does not ask again for an early answer. */
// biome-ignore lint/suspicious/noExplicitAny: the default applies to queries of every type
export const freshFor = (query: Query<any, any, any, any>) =>
  early.get(query) === query.state.dataUpdatedAt ? 5_000 : 0

/**
 * Asks for a screen's data as soon as its link is pointed at or followed, next to loading its code
 * instead of after it. Nothing waits for the answers; the screen reads them from the query cache.
 */
export function startFirstReads(
  queryClient: QueryClient,
  session: Session,
  { pathname, search }: { pathname: string; search: Record<string, unknown> },
) {
  const path = pathname.replace(/\/+$/, "")
  const item = navEntryOf(path)?.item
  if (!item || !session) return
  if (!(item.global ? canGlobal : can)(held(session, item.global), item.permission)) return
  // An address that filters its screen (`/orders?status=to_ship`) opens with another list.
  const filtered = Object.keys(search).some((key) => key !== "embedded")
  const [, list = "", id = ""] = /^(\/[^/]+)\/([a-z]+_[^/]+)$/.exec(path) ?? []
  const may = (permission: string) => can(session.permissions, permission)
  const reads =
    recordReads[list]?.(id, may) ?? (filtered ? undefined : screenReads[path]?.(may)) ?? []
  for (const options of reads) void readAhead(queryClient, options)
}

const held = (session: NonNullable<Session>, global = false) =>
  global ? session.globalPermissions : session.permissions
