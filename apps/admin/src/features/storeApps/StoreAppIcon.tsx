import type { AppIconChoice } from "@openmers/contract/appIcon"
import { APP_SIGNS, AppIcon } from "@openmers/ui"

/** The icon an app picked in its `app.json`. */
export function StoreAppIcon({ icon, className }: { icon: AppIconChoice; className?: string }) {
  return <AppIcon icon={APP_SIGNS[icon.glyph]} color={icon.color} className={className} />
}
