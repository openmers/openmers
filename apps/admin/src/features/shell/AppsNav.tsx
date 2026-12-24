import { Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

/** Main menu entries of the shop's own apps that this admin may open; hidden on the icon rail. */
export function AppsNav({ linkClass }: { linkClass: string }) {
  const { data } = useQuery({
    ...rpc.admin.storeApps.menu.queryOptions(),
    staleTime: 60_000,
  })
  if (!data || data.items.length === 0) return null
  return (
    <>
      <Text size="xsmall" weight="plus" className="px-2.5 pt-4 pb-1.5 text-sidebar-muted">
        {m.apps()}
      </Text>
      {data.items.map(({ key, name }) => (
        <Link key={key} to="/apps/$appKey" params={{ appKey: key }} className={linkClass}>
          <span className="truncate">{name}</span>
        </Link>
      ))}
    </>
  )
}
