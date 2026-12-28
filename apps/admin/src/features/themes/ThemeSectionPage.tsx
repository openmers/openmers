import { THEME_COLORS } from "@openmers/contract/themeSettings"
import { Alert, Hint, Skeleton, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { ThemeColorFields } from "./ThemeColorFields"
import { ThemeFields } from "./ThemeFields"
import { ThemePreview } from "./ThemePreview"
import {
  changedSettings,
  invalidSettings,
  serverErrorMessage,
  type ThemeState,
  withSetting,
} from "./themeForm"
import { isThemeSection, THEME_SECTIONS, type ThemeSection } from "./themeSections"

/** One part of the look, saved into the draft; the other parts stay as they are. */
export function ThemeSectionPage({ section }: { section: string }) {
  const query = useQuery(rpc.admin.themes.state.queryOptions())
  if (!isThemeSection(section)) return <NotFound />
  if (query.error) return <Alert variant="error">{serverErrorMessage(query.error)}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  return <SectionForm key={query.data.settings.version} section={section} state={query.data} />
}

function SectionForm({ section, state }: { section: ThemeSection; state: ThemeState }) {
  const canWrite = usePermissions().can("themes:write") && state.theme !== null
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const saved = state.settings.draft ?? state.settings.published
  const [settings, setSettings] = useState(saved)
  const { title, fields } = THEME_SECTIONS[section]
  const changes = changedSettings(saved, settings)
  const invalid = invalidSettings(settings)
  const set = (key: string, value: unknown) => setSettings((now) => withSetting(now, key, value))
  const save = useMutation({
    mutationFn: () => rpc.admin.themes.changeSettings({ changes }),
    onSuccess: () => {
      toast.success(m.draft_settings_saved())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.themes.key() })
      void navigate({ to: "/settings/theme", ignoreBlocker: true })
    },
    onError: (error) => toast.error(serverErrorMessage(error)),
  })
  const { appearance } = settings
  const shown = invalid.length > 0 ? saved : settings
  const colors = (label: string, dark: boolean) => (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2">
        <Text size="small" weight="plus">
          {label}
        </Text>
      </legend>
      <ThemeColorFields settings={settings} colors={THEME_COLORS} dark={dark} onChange={set} />
    </fieldset>
  )

  return (
    <SettingsForm
      title={title}
      closeTo="/settings/theme"
      canSave={canWrite}
      dirty={Object.keys(changes).length > 0}
      isPending={save.isPending}
      saveLabel={m.save_draft()}
      saveDisabled={Object.keys(changes).length === 0 || invalid.length > 0}
      onSave={() => save.mutate()}
    >
      <ThemePreview
        page={section === "checkout" ? THEME_SECTIONS.checkout.page : undefined}
        // the dark one stands with its colors further down
        settings={appearance === "auto" ? { ...shown, appearance: "light" } : shown}
      />
      <ThemeFields
        fields={fields}
        settings={settings}
        invalid={invalid}
        canWrite={canWrite}
        onChange={set}
      />
      {section === "colors" ? (
        <>
          <Hint>{m.theme_colors_hint()}</Hint>
          {appearance === "dark" ? null : colors(m.colors_of_a_light_page(), false)}
          {appearance === "auto" ? (
            <ThemePreview settings={{ ...shown, appearance: "dark" }} />
          ) : null}
          {appearance === "dark" || appearance === "auto"
            ? colors(m.colors_of_a_dark_page(), true)
            : null}
        </>
      ) : null}
    </SettingsForm>
  )
}
