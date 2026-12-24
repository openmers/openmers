import { Button, Container, Heading, Text } from "@openmers/ui"
import { useSuspenseQuery } from "@tanstack/react-query"
import { meQuery } from "../../lib/session"
import { type MailTemplate, mailTemplates } from "./mailTemplates"

/** First step of a new campaign: a ready text to change, or an empty page. */
export function TemplatePicker({
  onPick,
  onCancel,
}: {
  onPick: (template: MailTemplate) => void
  onCancel: () => void
}) {
  const { data } = useSuspenseQuery(meQuery())
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Heading level="h2">Choose a template</Heading>
          <Text size="small" className="text-muted-foreground">
            You can change everything afterwards.
          </Text>
        </div>
        <Button type="button" size="small" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {mailTemplates(data.languages[0]).map((template) => (
          <button
            key={template.id}
            type="button"
            onClick={() => onPick(template)}
            className="flex flex-col gap-1 rounded-lg border p-4 text-left hover:bg-muted"
          >
            <Text size="small" weight="plus">
              {template.label}
            </Text>
            <Text size="small" className="text-muted-foreground">
              {template.description}
            </Text>
          </button>
        ))}
      </div>
    </Container>
  )
}
