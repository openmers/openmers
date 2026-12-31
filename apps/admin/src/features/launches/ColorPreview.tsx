import { buttonVariants, cn } from "@openmers/ui"
import { ExternalLink } from "@openmers/ui/icons"
import { useShopUrl } from "../../lib/useShopUrl"
import { m } from "../../paraglide/messages.js"
import { mainColorsOf } from "../themes/themeForm"

/** Opens the shop with the colors of the launch, for whoever has the link and only on that page. */
export function ColorPreview({ theme }: { theme: Record<string, unknown> }) {
  const shop = useShopUrl()
  const colors = mainColorsOf(theme)
  if (colors.length === 0) return null
  const url = new URL("/", shop)
  const pairs = colors.map(([key, color]) => `${key}-${color.slice(1)}`)
  url.searchParams.set("om_colors", pairs.join("."))
  return (
    <a
      href={url.href}
      target="_blank"
      rel="noreferrer"
      className={cn(buttonVariants({ size: "small", variant: "secondary" }), "self-start")}
    >
      <ExternalLink aria-hidden />
      {m.launch_preview_colors()}
    </a>
  )
}
