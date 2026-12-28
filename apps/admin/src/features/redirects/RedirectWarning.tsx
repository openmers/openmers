import { Alert } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { useDebouncedValue } from "../../lib/useDebouncedValue"
import { m } from "../../paraglide/messages.js"

/** Says what stands at the old path now, because a redirect hides it. */
export function RedirectWarning({ fromPath }: { fromPath: string }) {
  const path = useDebouncedValue(fromPath.trim(), 300)
  const { data } = useQuery({
    ...rpc.admin.redirects.check.queryOptions({ input: { path } }),
    enabled: path.startsWith("/"),
    retry: false,
  })
  if (!data?.shows || path !== fromPath.trim()) return null
  return (
    <Alert variant="warning">
      {data.shows === "shop" ? m.redirect_from_a_shop_page() : m.redirect_hides_a_page()}
    </Alert>
  )
}
