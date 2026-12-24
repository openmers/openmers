import type { ComponentProps } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { usePermissions } from "../../lib/permissions"
import { STORE_SECTIONS, type StoreSection } from "./storeSections"

type Props = { section: StoreSection } & Pick<
  ComponentProps<typeof SettingsForm>,
  "dirty" | "isPending" | "onSave" | "children"
>

/** One part of the store details on its own page. */
export function StoreSectionForm({ section, ...rest }: Props) {
  const canSave = usePermissions().can("settings:write")
  return (
    <SettingsForm
      title={STORE_SECTIONS[section]}
      closeTo="/settings/store"
      canSave={canSave}
      {...rest}
    />
  )
}
