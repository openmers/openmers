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
  Text,
} from "@openmers/ui"
import { CircleCheck, X } from "@openmers/ui/icons"
import { type FormEvent, useState } from "react"
import type { ListedTask } from "../lib/task"
import { wordsOf } from "./words"

export default function Page({ lang, loaded }: { lang: string; loaded: ListedTask[] }) {
  const words = wordsOf(lang)
  const [tasks, setTasks] = useState(loaded)
  const [text, setText] = useState("")
  const [problem, setProblem] = useState<string>()

  async function change(name: string, input: unknown) {
    setProblem(undefined)
    try {
      await shop.run(name, input)
    } catch (error) {
      setProblem((error as Error).message)
    }
    await shop
      .run<ListedTask[]>("list")
      .then(setTasks)
      .catch((error: Error) => setProblem(error.message))
  }

  function add(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return
    setText("")
    void change("add", text)
  }

  const list = (title: string, shown: ListedTask[]) =>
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
      {tasks.length === 0 ? (
        <Container>
          <Empty icon={CircleCheck} title={words.none} description={words.hint} />
        </Container>
      ) : null}
      {list(
        words.open,
        tasks.filter((task) => task.doneBy === null),
      )}
      {list(
        words.done,
        tasks.filter((task) => task.doneBy !== null),
      )}
    </div>
  )
}
