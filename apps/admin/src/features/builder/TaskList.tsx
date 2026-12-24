import { Heading, StatusBadge, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

type Task = { title: string; state: "todo" | "doing" | "done" | "skipped"; note?: string }
type Call = { name: string; status: string; input: string }

const STATE = {
  todo: { label: m.waiting(), color: "grey" },
  doing: { label: m.working_2(), color: "blue" },
  done: { label: m.done(), color: "green" },
  skipped: { label: m.skipped(), color: "orange" },
} as const

const isTask = (value: unknown): value is Task =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Task).title === "string" &&
  Object.hasOwn(STATE, (value as Task).state)

function lastTasks(calls: readonly Call[]): Task[] {
  const call = calls.findLast(({ name, status }) => name === "tasks_set" && status === "done")
  if (!call) return []
  const { tasks } = JSON.parse(call.input) as { tasks?: unknown[] }
  return (tasks ?? []).filter(isTask)
}

/** The agent's own list for a wish with several parts, as it last left it. */
export function TaskList({ calls }: { calls: readonly Call[] }) {
  const tasks = lastTasks(calls)
  if (tasks.length === 0) return null
  return (
    <section aria-label={m.parts()} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <Heading level="h3">{m.parts()}</Heading>
      <ol className="flex flex-col gap-2">
        {tasks.map(({ title, state, note }) => (
          <li key={title} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <Text size="small">{title}</Text>
              <StatusBadge color={STATE[state].color}>{STATE[state].label}</StatusBadge>
            </div>
            {note ? (
              <Text size="xsmall" className="text-muted-foreground">
                {note}
              </Text>
            ) : null}
          </li>
        ))}
      </ol>
    </section>
  )
}
