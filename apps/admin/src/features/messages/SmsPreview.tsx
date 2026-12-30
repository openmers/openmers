import { Alert, Text } from "@openmers/ui"
import { serverText } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"

/** An SMS as it stands on a phone, with how many messages it is charged as. */
export function SmsPreview({
  sms: { text, count, problem },
}: {
  sms: { text: string; count: number; problem: string | null }
}) {
  return (
    <div className="flex flex-col gap-3 bg-muted p-4">
      {problem ? <Alert variant="error">{serverText(problem) ?? problem}</Alert> : null}
      <p className="max-w-sm whitespace-pre-wrap break-words rounded-xl rounded-es-none bg-background p-3 text-sm shadow-sm">
        {text}
      </p>
      <Text size="xsmall" className="text-muted-foreground">
        {m.sms_count({ count, letters: text.length })}
      </Text>
    </div>
  )
}
