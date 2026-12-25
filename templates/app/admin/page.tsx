import { shop } from "@openmers/app"
import { Alert, Button, Container, Heading, Input, toast } from "@openmers/ui"
import { useState } from "react"
import { MAX_LENGTH } from "../lib/note"

export default function Page({ loaded }: { loaded: string }) {
  const [text, setText] = useState(loaded)
  const [problem, setProblem] = useState<string>()

  async function save() {
    setProblem(undefined)
    try {
      await shop.run("save", text)
      toast.success("Saved")
    } catch (error) {
      setProblem((error as Error).message)
    }
  }

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h1">Delivery note</Heading>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      <Input
        aria-label="Note"
        placeholder="Order before 2 pm and it ships today."
        maxLength={MAX_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div>
        <Button onClick={save}>Save</Button>
      </div>
    </Container>
  )
}
