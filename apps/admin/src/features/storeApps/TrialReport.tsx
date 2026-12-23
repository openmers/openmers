import { Alert, Heading, Text } from "@openmers/ui"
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
            {step.ok ? `${step.step} worked` : `${step.step}: ${step.message}`}
          </Alert>
          <pre className="code-body overflow-x-auto rounded-md border p-3">
            {[...step.logs, step.ok ? JSON.stringify(step.output, null, 2) : ""].join("\n")}
          </pre>
        </div>
      ))}
      <Heading level="h3">What would change in the shop</Heading>
      <Text size="small">
        {changes.length === 0
          ? "Nothing beside the app's own records."
          : changes
              .map(({ action, entity }) => [action, entity].filter(Boolean).join(" "))
              .join(", ")}
      </Text>
      {started.length > 0 ? (
        <Text size="small">
          What would follow: {started.map(({ what, times }) => `${what} (${times})`).join(", ")}
        </Text>
      ) : null}
    </div>
  )
}
