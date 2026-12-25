import { shop } from "@openmers/app"
import { Alert, Button, Container, Heading, Input, toast } from "@openmers/ui"
import { useEffect, useState } from "react"

export default function Page() {
  const [text, setText] = useState("")
  const [problem, setProblem] = useState<string>()
  const failed = (error: Error) => setProblem(error.message)
  useEffect(() => {
    shop
      .run("read")
      .then((saved) => setText(saved as string))
      .catch((error: Error) => setProblem(error.message))
  }, [])

  const save = () =>
    shop
      .run("save", text)
      .then(() => toast.success("Saved"))
      .catch(failed)

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h1">Delivery note</Heading>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      <Input
        aria-label="Note"
        placeholder="Order before 2 pm and it ships today."
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div>
        <Button onClick={save}>Save</Button>
      </div>
    </Container>
  )
}
