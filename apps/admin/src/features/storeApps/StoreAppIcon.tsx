import type { AppIconChoice } from "@openmers/contract/appIcon"
import { APP_SIGNS, AppIcon } from "@openmers/ui"
/** The same sign without color, in a thin frame: how the dark menu shows it beside its other icons. */
export function StoreAppMenuIcon({ icon }: { icon: AppIconChoice }) {
  const Glyph = APP_SIGNS[icon.glyph]
  return (
    <span
      data-slot="app-menu-icon"
      className="flex size-4 shrink-0 items-center justify-center rounded-sm bg-sidebar-accent opacity-75 ring-1 ring-current"
    >
      <Glyph aria-hidden className="size-2.75" strokeWidth={2.25} />
    </span>
  )
}

/** The icon an app picked in its `app.json`. */
export function StoreAppIcon({ icon, className }: { icon: AppIconChoice; className?: string }) {
  return <AppIcon icon={APP_SIGNS[icon.glyph]} color={icon.color} className={className} />
}
