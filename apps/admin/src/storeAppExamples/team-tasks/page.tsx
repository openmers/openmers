import { shop } from "@openmers/app"
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Container,
  Empty,
  Heading,
  IconButton,
  Input,
  Skeleton,
  Text,
} from "@openmers/ui"
import { CircleCheck, X } from "@openmers/ui/icons"
import { type FormEvent, useCallback, useEffect, useState } from "react"
import { wordsOf } from "./words"

type Task = { key: string; text: string; addedBy: string; doneBy: string | null }

export default function Page({ lang }: { lang: string }) {
  const words = wordsOf(lang)
  const [tasks, setTasks] = useState<Task[]>()
  const [text, setText] = useState("")
  const [problem, setProblem] = useState<string>()
  const load = useCallback(async () => setTasks((await shop.run("list")) as Task[]), [])
  useEffect(() => {
    load().catch((error: Error) => setProblem(error.message))
  }, [load])

  async function change(name: string, input: unknown) {
    setProblem(undefined)
    try {
      await shop.run(name, input)
    } catch (error) {
      setProblem((error as Error).message)
    }
    await load().catch((error: Error) => setProblem(error.message))
  }

  function add(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return
    setText("")
    void change("add", text)
  }

  const list = (title: string, shown: Task[]) =>
    shown.length > 0 ? (
      <Container className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Heading level="h2">{title}</Heading>
          <Badge>{shown.length}</Badge>
        </div>
        <ul className="flex flex-col divide-y">
          {shown.map((task) => (
            <li key={task.key} className="flex items-center gap-3 py-3">
              <Checkbox
                aria-label={task.text}
                checked={task.doneBy !== null}
                onCheckedChange={(done) => change("finish", { key: task.key, done: done === true })}
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <Text weight="plus">{task.text}</Text>
                <Text size="small" className="text-muted-foreground">
                  {task.doneBy === null
                    ? `${words.addedBy} ${task.addedBy}`
                    : `${words.doneBy} ${task.doneBy}`}
                </Text>
              </div>
              <IconButton
                aria-label={`${words.remove}: ${task.text}`}
                variant="transparent"
                onClick={() => change("remove", task.key)}
              >
                <X />
              </IconButton>
            </li>
          ))}
        </ul>
      </Container>
    ) : null

  return (
    <div className="flex flex-col gap-4">
      <Heading level="h1">{words.title}</Heading>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      <form onSubmit={add} className="flex items-center gap-2">
        <div className="flex-1">
          <Input
            aria-label={words.what}
            placeholder={words.example}
            maxLength={200}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={!text.trim()}>
          {words.add}
        </Button>
      </form>
      {!tasks && !problem ? <Skeleton className="h-40 w-full" /> : null}
      {tasks?.length === 0 ? (
        <Container>
          <Empty icon={CircleCheck} title={words.none} description={words.hint} />
        </Container>
      ) : null}
      {list(
        words.open,
        (tasks ?? []).filter((task) => task.doneBy === null),
      )}
      {list(
        words.done,
        (tasks ?? []).filter((task) => task.doneBy !== null),
      )}
    </div>
  )
}
