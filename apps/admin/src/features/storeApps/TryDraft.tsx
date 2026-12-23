import {
  Alert,
  Button,
  Container,
  Heading,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  Textarea,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { serverErrorMessage } from "../apps/appsForm"
import { TrialReport } from "./TrialReport"
import type { DraftReview } from "./types"

/** Runs one function of the draft by hand; the shop can only be read, records stay in the draft. */
export function TryDraft({ review }: { review: DraftReview }) {
  const [run, setRun] = useState(review.functions[0] ?? "")
  const [input, setInput] = useState("")
  const attempt = useMutation({
    mutationFn: () => {
      const value: unknown = input.trim() ? JSON.parse(input) : null
      return rpc.admin.storeApps.drafts.try({ id: review.id, run, input: value })
    },
  })
  const trial = useMutation({
    mutationFn: () => {
      const value: unknown = input.trim() ? JSON.parse(input) : null
      return rpc.admin.storeApps.drafts.rehearse({ id: review.id, steps: [{ run, input: value }] })
    },
  })
  if (review.functions.length === 0) return null
  const result = attempt.data
  const error = attempt.error ?? trial.error
  const failed = error instanceof SyntaxError ? "The input is not valid JSON" : error
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">Try a function</Heading>
      <Text size="small" className="text-muted-foreground">
        A draft can read the shop but not change it. What it saves is thrown away with the draft. On
        a copy it may change everything: the copy is deleted afterwards, and nothing leaves it.
      </Text>
      <div className="flex flex-col gap-1">
        <Label htmlFor="try-run">Function</Label>
        <Select value={run} onValueChange={setRun}>
          <SelectTrigger id="try-run">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {review.functions.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="try-input">Input (JSON)</Label>
        <Textarea
          id="try-input"
          rows={3}
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          isLoading={trial.isPending}
          onClick={() => {
            attempt.reset()
            trial.mutate()
          }}
        >
          Run on a copy of the shop
        </Button>
        <Button
          type="button"
          variant="secondary"
          isLoading={attempt.isPending}
          onClick={() => {
            trial.reset()
            attempt.mutate()
          }}
        >
          Run
        </Button>
      </div>
      {failed ? (
        <Alert variant="error">
          {typeof failed === "string" ? failed : serverErrorMessage(failed)}
        </Alert>
      ) : null}
      {result ? (
        <Alert variant={result.ok ? "success" : "error"}>
          {result.ok ? "It worked" : result.message}
        </Alert>
      ) : null}
      {result ? (
        <pre className="code-body overflow-x-auto rounded-md border p-3">
          {[...result.logs, result.ok ? JSON.stringify(result.output, null, 2) : ""].join("\n")}
        </pre>
      ) : null}
      {trial.data ? <TrialReport report={trial.data} /> : null}
    </Container>
  )
}
