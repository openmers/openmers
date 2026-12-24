import { Badge, Container, cn, Heading, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { changedLines } from "./changedLines"
import type { DraftReview } from "./types"

type Change = DraftReview["changes"][number]

const kind = ({ before, after }: Change) => {
  if (before === null) return { label: m.new(), color: "green" } as const
  return after === null
    ? ({ label: m.removed(), color: "red" } as const)
    : ({ label: m.changed(), color: "orange" } as const)
}

/** Every file that would differ from the live version, with its changed lines. */
export function DraftChanges({ changes }: { changes: DraftReview["changes"] }) {
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.files()}</Heading>
      {changes.length === 0 ? (
        <Text size="small">{m.nothing_differs_from_the_live_version()}</Text>
      ) : null}
      {changes.map((change) => {
        const { label, color } = kind(change)
        const { removed, added } = changedLines(change.before, change.after)
        return (
          <details key={change.name} className="rounded-md border">
            <summary className="flex cursor-pointer items-center gap-2 p-3">
              <Text size="small" weight="plus">
                {change.name}
              </Text>
              <Badge color={color}>{label}</Badge>
              <Text size="small" className="text-muted-foreground">
                +{added.length} −{removed.length}
              </Text>
            </summary>
            <pre className="code-body overflow-x-auto border-t p-3">
              <Lines sign="-" lines={removed} className="bg-critical" />
              <Lines sign="+" lines={added} className="bg-success" />
            </pre>
          </details>
        )
      })}
    </Container>
  )
}

function Lines(props: { sign: string; lines: string[]; className: string }) {
  if (props.lines.length === 0) return null
  return (
    <span className={cn("block", props.className)}>
      {props.lines.map((line) => `${props.sign} ${line}`).join("\n")}
    </span>
  )
}
