import { type AppRecord, shop } from "@openmers/app"
import { Alert, Button, Container, Heading, Text } from "@openmers/ui"
import { useState } from "react"
import type { Task } from "../lib/task"

type Tasks = AppRecord<Task>[]

export default function Page({ loaded }: { loaded: Tasks }) {
  const [tasks, setTasks] = useState(loaded)
  const [problem, setProblem] = useState<string>()

  async function pack(key: string) {
    setProblem(undefined)
    try {
      await shop.run("pack", key)
      setTasks(await shop.run<Tasks>("list"))
    } catch (error) {
      setProblem((error as Error).message)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Heading level="h1">Packing list</Heading>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      {tasks.length === 0 ? <Text>Nothing to pack.</Text> : null}
      {tasks.map(({ key, data }) => (
        <Container key={key} className="flex items-center justify-between gap-4">
          <div>
            <Text weight="plus">{data.number}</Text>
            {data.lines.map((line) => (
              <Text key={line.name}>
                {line.quantity} × {line.name}
              </Text>
            ))}
          </div>
          {data.packedBy ? (
            <Text>Packed by {data.packedBy}</Text>
          ) : (
            <Button onClick={() => pack(key)}>Packed</Button>
          )}
        </Container>
      ))}
    </div>
  )
}
