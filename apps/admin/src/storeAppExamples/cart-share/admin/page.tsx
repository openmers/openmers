import {
  Container,
  Empty,
  Heading,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { Send } from "@openmers/ui/icons"
import type { Links } from "../functions/links"
import { Settings } from "./settings"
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
      <div className="grid grid-cols-3 gap-4">
        {(["links", "opened", "taken"] as const).map((what) => (
          <Container key={what} className="flex flex-col gap-1">
            <Text size="small" className="text-muted-foreground">
              {words[what]}
            </Text>
            <Heading level="h2">{links.totals[what].toLocaleString(lang)}</Heading>
          </Container>
        ))}
      </div>
      <Settings saved={links.look} suggested={links.suggested} words={words} lang={lang} />
      <Container className="flex flex-col gap-3">
        <Heading level="h2">{words.newest}</Heading>
        {links.newest.length === 0 ? (
          <Empty icon={Send} title={words.none} description={words.noneHint} />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>{words.made}</TableHeaderCell>
                <TableHeaderCell>{words.content}</TableHeaderCell>
                <TableHeaderCell className="text-right">{words.opened}</TableHeaderCell>
                <TableHeaderCell className="text-right">{words.taken}</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {links.newest.map(({ code, at, items, pieces, opened, taken }) => (
                <TableRow key={code}>
                  <TableCell>
                    {new Date(at).toLocaleString(lang, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </TableCell>
                  <TableCell>{words.items(items, pieces)}</TableCell>
                  <TableCell className="text-right">{opened.toLocaleString(lang)}</TableCell>
                  <TableCell className="text-right">{taken.toLocaleString(lang)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Container>
    </div>
  )
}
