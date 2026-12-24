import { Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

/** The mail as the customer gets it, in a frame that runs nothing. */
export function TemplatePreview({ subject, html }: { subject: string; html: string }) {
  return (
    <div className="flex flex-col gap-2">
      <Text size="small" weight="plus">
        {m.preview_subject({ subject })}
      </Text>
      <iframe
        title={m.template_preview()}
        sandbox=""
        srcDoc={html}
        className="min-h-64 w-full rounded-lg border bg-background"
      />
    </div>
  )
}
