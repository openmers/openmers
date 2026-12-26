import { Container, Heading, Text } from "@openmers/ui"
import type { Links } from "../functions/links"
import type { AdminWords } from "./words"

/** What came of all links together. */
export function Totals({
  totals,
  words,
  lang,
}: {
  totals: Links["totals"]
  words: AdminWords
  lang: string
}) {
  return (
    <div className="grid grid-cols-3 gap-4">
      {(["links", "opened", "taken"] as const).map((what) => (
        <Container key={what} className="flex flex-col gap-1">
          <Text size="small" className="text-muted-foreground">
            {words[what]}
          </Text>
          <Heading level="h2">{totals[what].toLocaleString(lang)}</Heading>
        </Container>
      ))}
    </div>
  )
}
