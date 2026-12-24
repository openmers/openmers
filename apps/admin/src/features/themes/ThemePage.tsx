import { Alert, Skeleton } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { ThemeBuilds } from "./ThemeBuilds"
import { ThemeSettingsEditor } from "./ThemeSettingsEditor"
import { serverErrorMessage } from "./themeForm"

/** Theme settings for the active channel: builds, draft editor, publish and rollback. */
export function ThemePage() {
  const { can } = usePermissions()
  const canWrite = can("themes:write")
  const query = useQuery(rpc.admin.themes.state.queryOptions())

  if (query.error) {
    return <Alert variant="error">{serverErrorMessage(query.error)}</Alert>
  }
  if (!query.data) return <Skeleton className="h-48 w-full" />

  const state = query.data
  return (
    <SettingsPage
      title={m.theme()}
      hint={
        state.theme
          ? m.active_channel({ name: state.theme.name, source: state.theme.source })
          : m.no_theme_is_linked_to_this_channel()
      }
    >
      <ThemeBuilds state={state} canWrite={canWrite} />
      {/* Keyed by version: a save, publish or conflict reload starts from the server copy. */}
      <ThemeSettingsEditor key={state.settings.version} state={state} canWrite={canWrite} />
    </SettingsPage>
  )
}
