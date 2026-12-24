import type { ComponentProps } from "react"
import { SettingsDialog } from "../../components/SettingsDialog"
import { usePermissions } from "../../lib/permissions"
import { STORE_SECTIONS, type StoreSection } from "./storeSections"

type Props = { section: StoreSection } & Pick<
  ComponentProps<typeof SettingsDialog>,
  "dirty" | "isPending" | "onSave" | "children"
>

/** One part of the store details over the page, as its own address. */
export function StoreDialog({ section, ...rest }: Props) {
  const canSave = usePermissions().can("settings:write")
  return (
    <SettingsDialog
      title={STORE_SECTIONS[section]}
      closeTo="/settings/store"
      canSave={canSave}
      {...rest}
    />
  )
}
