import type { AppRecord } from "@openmers/app"
import {
  Container,
  Heading,
  StatusBadge,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import type { LogEntry } from "../lib/types"
import { useWords } from "./words"

const COLOR = { waiting: "grey", delivered: "green", failed: "red" } as const

export function Log({ entries, lang }: { entries: AppRecord<LogEntry>[]; lang: string }) {
  const words = useWords()
  const time = new Intl.DateTimeFormat(lang, { dateStyle: "short", timeStyle: "short" })
  return (
    <Container className="flex flex-col gap-3">
      <div>
        <Heading level="h2">{words.log}</Heading>
        <Text size="small" className="text-muted-foreground">
          {words.logHint}
        </Text>
      </div>
      {entries.length === 0 ? <Text size="small">{words.noLog}</Text> : null}
      {entries.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{words.when}</TableHeaderCell>
              <TableHeaderCell>{words.to}</TableHeaderCell>
              <TableHeaderCell>{words.what}</TableHeaderCell>
              <TableHeaderCell>{words.state}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map(({ key, data }) => (
              <TableRow key={key}>
                <TableCell>{time.format(data.at)}</TableCell>
                <TableCell>{data.to}</TableCell>
                <TableCell>{data.kind === "test" ? words.testKind : words[data.kind]}</TableCell>
                <TableCell>
                  <StatusBadge color={COLOR[data.state]}>{words[data.state]}</StatusBadge>
                  {data.why ? <Text size="small">{data.why}</Text> : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </Container>
  )
}
