import { Button, Hint, Input, Popover, PopoverContent, PopoverTrigger } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useState } from "react"
import { LanguageLabel } from "../../components/LanguageLabel"
import { LANGUAGE_CODES } from "../../lib/languageCodes"
import { languageName, ownLanguageName } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"

/** Case and accents do not matter, nor the dots of the Turkish İ and ı. */
const fold = (text: string) =>
  text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i")

const choices = LANGUAGE_CODES.map((code) => ({
  code,
  search: fold(`${languageName(code)} ${ownLanguageName(code)} ${code}`),
})).sort((a, b) => a.search.localeCompare(b.search))

/** Button that opens the languages the shop does not have yet, found by name or code. */
export function AddLanguage({
  taken,
  isLoading,
  onAdd,
}: {
  taken: readonly string[]
  isLoading: boolean
  onAdd: (code: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const wanted = fold(search.trim())
  const found = choices.filter((item) => !taken.includes(item.code) && item.search.includes(wanted))

  function change(next: boolean) {
    setOpen(next)
    if (next) setSearch("")
  }

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger asChild>
        <Button type="button" size="small" isLoading={isLoading}>
          <Plus aria-hidden />
          {m.add_language()}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-72 flex-col gap-2 p-2">
        <Input
          type="search"
          aria-label={m.search_languages()}
          placeholder={m.search_languages()}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <ul className="flex max-h-64 flex-col overflow-y-auto">
          {found.map(({ code }) => (
            <li key={code}>
              <Button
                type="button"
                size="small"
                variant="transparent"
                className="w-full justify-start"
                onClick={() => {
                  setOpen(false)
                  onAdd(code)
                }}
              >
                <LanguageLabel code={code} />
              </Button>
            </li>
          ))}
        </ul>
        {found.length === 0 ? <Hint>{m.nothing_found_2()}</Hint> : null}
      </PopoverContent>
    </Popover>
  )
}
