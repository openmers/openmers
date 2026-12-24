import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"
import { LanguageLabel } from "../../components/LanguageLabel"
import { m } from "../../paraglide/messages.js"

/** Picks one of the shop's languages; a shop with one has nothing to pick. */
export function TemplateLanguage({
  languages,
  value,
  onChange,
}: {
  languages: string[]
  value: string
  onChange: (lang: string) => void
}) {
  if (languages.length < 2) return null
  return (
    <Select value={value} onValueChange={onChange} size="small">
      <SelectTrigger aria-label={m.template_language()} className="w-auto gap-2">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {languages.map((lang) => (
          <SelectItem key={lang} value={lang}>
            <span className="flex items-center gap-2">
              <LanguageLabel code={lang} />
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
