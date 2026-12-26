import { Heading, Text } from "@openmers/ui"
import type { Links } from "../functions/links"
import { Newest } from "./newest"
import { Settings } from "./settings"
import { Totals } from "./totals"
import { adminWordsOf } from "./words"

/** What came of the links, and how the button looks. */
export default function Page({ lang, loaded: links }: { lang: string; loaded: Links }) {
  const words = adminWordsOf(lang)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h1">{words.title}</Heading>
        <Text size="small" className="text-muted-foreground">
          {words.intro}
        </Text>
      </div>
      <Totals totals={links.totals} words={words} lang={lang} />
      <Settings saved={links.look} suggested={links.suggested} words={words} lang={lang} />
      <Newest links={links.newest} words={words} lang={lang} />
    </div>
  )
}
