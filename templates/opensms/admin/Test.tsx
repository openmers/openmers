import { shop } from "@openmers/app"
import { Alert, Button, Input, Label, Text, toast } from "@openmers/ui"
import { type FormEvent, useState } from "react"
import { useWords } from "./words"

export function Test({ onSent }: { onSent: () => Promise<void> }) {
  const words = useWords()
  const [number, setNumber] = useState("")
  const [problem, setProblem] = useState<string>()
  const [sending, setSending] = useState(false)

  async function send(event: FormEvent) {
    event.preventDefault()
    setProblem(undefined)
    setSending(true)
    try {
      await shop.run("test", number)
      toast.success(words.sent)
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setSending(false)
    }
    await onSent()
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor="number">{words.number}</Label>
        <div className="flex gap-2">
          <Input
            id="number"
            type="tel"
            autoComplete="tel"
            placeholder="0555 111 22 33"
            className="max-w-xs"
            value={number}
            onChange={(event) => setNumber(event.target.value)}
          />
          <Button type="submit" variant="secondary" isLoading={sending} disabled={!number.trim()}>
            {words.sendTest}
          </Button>
        </div>
        <Text size="small" className="text-muted-foreground">
          {words.testHint}
        </Text>
      </div>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
    </form>
  )
}
