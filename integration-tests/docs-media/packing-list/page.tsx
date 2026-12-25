import { shop } from "@openmers/app"
import { Alert, Button, Container, Heading, Text } from "@openmers/ui"
import { useEffect, useState } from "react"

type Line = { name: string; quantity: number }
type Task = { key: string; data: { number: string; lines: Line[]; packedBy: string | null } }

export default function Page() {
  const [tasks, setTasks] = useState<Task[]>()
  const [problem, setProblem] = useState<string>()
  const load = () =>
    shop
      .run("list")
      .then((all) => setTasks(all as Task[]))
      .catch((error: Error) => setProblem(error.message))
  useEffect(() => {
    load()
  }, [])

  const pack = (key: string) =>
    shop
      .run("pack", key)
      .then(load)
      .catch((error: Error) => setProblem(error.message))

  return (
    <div className="flex flex-col gap-3">
      <Heading level="h1">Packing list</Heading>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      {tasks?.length === 0 ? <Text>Nothing to pack.</Text> : null}
      {tasks?.map(({ key, data }) => (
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
