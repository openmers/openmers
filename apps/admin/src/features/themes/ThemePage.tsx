import { THEME_COLORS } from "@openmers/contract/themeSettings"
import { Alert, Container, SkeletonCard } from "@openmers/ui"
import { CreditCard, Image, Layers, Palette, Type } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { ThemeBuilds } from "./ThemeBuilds"
import { ThemeDraft } from "./ThemeDraft"
import { ThemePreview } from "./ThemePreview"
import { ALL_COLOR_KEYS, serverErrorMessage } from "./themeForm"
import { THEME_SECTIONS, type ThemeSection } from "./themeSections"

const ICONS = { colors: Palette, text: Type, shape: Layers, layout: Image, checkout: CreditCard }

/** What a part is set to now, in a few words. */
function summary(section: ThemeSection, settings: Record<string, unknown>): string {
  const set = THEME_SECTIONS[section].fields.flatMap((field) => {
    const value = settings[field.key]
    if (value === undefined) return []
    if (field.kind === "color") return `${field.label}: ${value}`
    if (field.kind === "number") return `${field.label}: ${value}${field.unit ?? ""}`
    return `${field.label}: ${field.options.find((one) => one.value === value)?.label ?? value}`
  })
  if (section === "colors") {
    const own = ALL_COLOR_KEYS.filter((key) => key in settings).length
    if (own > 0) set.push(m.own_colors({ count: own, all: THEME_COLORS.length * 2 }))
  }
  return set.join(" · ") || m.as_the_theme_has_it()
}

/** The look of the active channel's shop: its parts, the draft and the builds. */
export function ThemePage() {
  const canWrite = usePermissions().can("themes:write")
  const query = useQuery(rpc.admin.themes.state.queryOptions())
  if (query.error) return <Alert variant="error">{serverErrorMessage(query.error)}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  const state = query.data
  const settings = state.settings.draft ?? state.settings.published

  return (
    <SettingsPage title={m.theme()} hint={m.theme_page_hint()}>
      {state.theme ? null : (
        <Alert variant="warning">{m.no_theme_is_linked_to_this_channel_so()}</Alert>
      )}
      <ThemeDraft state={state} canWrite={canWrite} />
      <LinkRows label={m.theme()}>
        {(Object.keys(THEME_SECTIONS) as ThemeSection[]).map((section) => (
          <LinkRow
            key={section}
            link={{ to: "/settings/theme/$section", params: { section } }}
            icon={ICONS[section]}
            title={THEME_SECTIONS[section].title}
            hint={summary(section, settings)}
          />
        ))}
      </LinkRows>
      <SettingsSection title={m.preview()}>
        <Container>
          <ThemePreview settings={settings} />
        </Container>
      </SettingsSection>
      <ThemeBuilds state={state} canWrite={canWrite} />
    </SettingsPage>
  )
}
