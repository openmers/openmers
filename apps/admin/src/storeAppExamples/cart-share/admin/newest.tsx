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
} from "@openmers/ui"
import { Send } from "@openmers/ui/icons"
import type { ListedLink } from "../functions/links"
import type { AdminWords } from "./words"

/** The newest links, and what came of each. */
export function Newest({
  links,
  words,
  lang,
}: {
  links: ListedLink[]
  words: AdminWords
  lang: string
}) {
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{words.newest}</Heading>
      {links.length === 0 ? (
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
            {links.map(({ code, at, items, pieces, opened, taken }) => (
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
  )
}
