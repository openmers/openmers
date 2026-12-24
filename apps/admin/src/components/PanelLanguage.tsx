import { LOCALES } from "@openmers/contract"
import { Button } from "@openmers/ui"
import { showPanelIn } from "../lib/languages"
import { getLocale } from "../paraglide/runtime.js"
import { LanguageLabel } from "./LanguageLabel"

/** Before signing in: the languages of the panel, in a row. */
export function PanelLanguage() {
  return (
    <div className="flex flex-wrap justify-center gap-1">
      {LOCALES.map((lang) => (
        <Button
          key={lang}
          type="button"
          size="small"
          variant="transparent"
          lang={lang}
          aria-pressed={lang === getLocale()}
          onClick={() => showPanelIn(lang)}
        >
          <LanguageLabel code={lang} own />
        </Button>
      ))}
    </div>
  )
}
