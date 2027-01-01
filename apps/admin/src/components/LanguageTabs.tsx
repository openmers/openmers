import { Label, TabsList, TabsTrigger } from "@openmers/ui"
import { LanguageLabel } from "./LanguageLabel"

/** Chooses the language of the texts below, inside `Tabs`. A shop with one language has nothing to choose. */
export function LanguageTabs({ label, langs }: { label?: string; langs: readonly string[] }) {
  if (langs.length < 2) return null
  return (
    <>
      {label ? <Label>{label}</Label> : null}
      <TabsList aria-label={label}>
        {langs.map((lang) => (
          <TabsTrigger key={lang} value={lang}>
            <LanguageLabel code={lang} />
          </TabsTrigger>
        ))}
      </TabsList>
    </>
  )
}
