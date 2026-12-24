import { Alert, Heading, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import type { Trial } from "./types"

/** What a trial on a copy of the shop did, and what would follow in the real one. */
export function TrialReport({ report }: { report: Trial }) {
  const { steps, changes, started } = report
  return (
    <div className="flex flex-col gap-3">
      {steps.map((step, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a finished list, the same step can come twice
        <div key={i} className="flex flex-col gap-2">
          <Alert variant={step.ok ? "success" : "error"}>
            {step.ok ? m.worked({ step: step.step }) : `${step.step}: ${step.message}`}
          </Alert>
          <pre className="code-body overflow-x-auto rounded-md border p-3">
            {[...step.logs, step.ok ? JSON.stringify(step.output, null, 2) : ""].join("\n")}
          </pre>
        </div>
      ))}
      <Heading level="h3">{m.what_would_change_in_the_shop()}</Heading>
      <Text size="small">
        {changes.length === 0
          ? m.nothing_beside_the_apps_own_records()
          : changes
              .map(({ action, entity }) => [action, entity].filter(Boolean).join(" "))
              .join(", ")}
      </Text>
      {started.length > 0 ? (
        <Text size="small">
          {m.what_would_follow({
            started: started.map(({ what, times }) => `${what} (${times})`).join(", "),
          })}
        </Text>
      ) : null}
    </div>
  )
}
