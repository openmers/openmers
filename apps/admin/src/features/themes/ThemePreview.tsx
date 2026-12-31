import { buttonVariants } from "@openmers/ui"
import { ExternalLink } from "@openmers/ui/icons"
import { useDebouncedValue } from "../../lib/useDebouncedValue"
import { useShopUrl } from "../../lib/useShopUrl"
import { m } from "../../paraglide/messages.js"

/** The shop with these settings, which nobody else sees; `om_pick` keeps the visit out of the reports. */
export function ThemePreview({
  settings,
  page = "/",
}: {
  settings: Record<string, unknown>
  page?: string
}) {
  const shop = useShopUrl()
  const look = useDebouncedValue(JSON.stringify(settings), 500)
  const url = new URL(page, shop)
  url.searchParams.set("om_theme", look)
  const framed = new URL(url)
  framed.searchParams.set("om_pick", "1")
  return (
    <div className="flex flex-col items-start gap-2">
      <iframe
        title={m.store_preview()}
        src={framed.href}
        className="h-96 w-full rounded-(--radius-card) border border-border bg-background"
      />
      <a
        href={url.href}
        target="_blank"
        rel="noreferrer"
        className={buttonVariants({ size: "small", variant: "secondary" })}
      >
        <ExternalLink aria-hidden />
        {m.open_the_preview()}
      </a>
    </div>
  )
}
