import { Alert, Button, Container, Heading, Input, Label, Text } from "@openmers/ui"
import type { FormEvent, ReactNode } from "react"
import { PanelLanguage } from "../../components/PanelLanguage"

type Field = {
  name: string
  label: string
  type: string
  autoComplete: string
  autoFocus?: boolean
}

/** Centered card with labelled fields; shared by login and first-run setup. */
export function AuthCard({
  title,
  description,
  fields,
  submitLabel,
  error,
  pending,
  children,
  footer,
  onSubmit,
}: {
  title: string
  description?: string
  fields: Field[]
  submitLabel: string
  error?: ReactNode
  pending: boolean
  /** Extra controls posted with the form (e.g. named selects); their values join the result. */
  children?: ReactNode
  /** Shown under the form (e.g. a link to another auth page). */
  footer?: ReactNode
  onSubmit: (values: Record<string, string>) => void
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onSubmit(Object.fromEntries([...data].map(([name, value]) => [name, String(value)])))
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <Container className="flex w-full max-w-sm flex-col gap-4">
        <Heading level="h2">{title}</Heading>
        {description ? <Text size="small">{description}</Text> : null}
        {error ? (
          <Alert variant="error" role="alert">
            {error}
          </Alert>
        ) : null}
        <form className="flex flex-col gap-3" onSubmit={submit}>
          {fields.map((field) => (
            <div key={field.name} className="flex flex-col gap-1">
              <Label htmlFor={field.name}>{field.label}</Label>
              <Input
                id={field.name}
                name={field.name}
                type={field.type}
                autoComplete={field.autoComplete}
                autoFocus={field.autoFocus}
                required
              />
            </div>
          ))}
          {children}
          <Button type="submit" isLoading={pending} className="w-full">
            {submitLabel}
          </Button>
        </form>
        {footer}
        <PanelLanguage />
      </Container>
    </div>
  )
}
