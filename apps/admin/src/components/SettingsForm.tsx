import { Button, Container } from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import type { FormEvent, ReactNode } from "react"
import { usePageTitle } from "../features/shell/usePageTitle"
import { useUnsavedGuard } from "../lib/useUnsavedGuard"
import { m } from "../paraglide/messages.js"
import { SettingsPage } from "./SettingsPage"

type Props = {
  title: string
  hint?: ReactNode
  /** What can be done with the record besides saving it, next to the title. */
  action?: ReactNode
  /** The page it was opened from. */
  closeTo: string
  /** What that page is called in the breadcrumb, unless the menu names it already. */
  parent?: string
  canSave: boolean
  dirty: boolean
  isPending: boolean
  onSave: () => void
  saveLabel?: string
  /** Off until something was changed, unless the form itself says what is missing. */
  saveDisabled?: boolean
  /** Skips the browser's own checks where the form words them itself. */
  noValidate?: boolean
  /** Actions at the start of the footer, such as deleting the record. */
  extra?: ReactNode
  /** The children bring cards of their own. */
  cards?: boolean
  children: ReactNode
}

/** A page with one form, a level below the page it was opened from. */
export function SettingsForm({
  title,
  hint,
  action,
  closeTo,
  parent,
  canSave,
  dirty,
  isPending,
  onSave,
  saveLabel = m.save(),
  saveDisabled = !dirty,
  noValidate,
  extra,
  cards,
  children,
}: Props) {
  const navigate = useNavigate()
  usePageTitle(title, parent ? { label: parent, to: closeTo } : undefined)
  useUnsavedGuard(dirty, m.your_changes_have_not_been_saved())

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSave()
  }

  return (
    <SettingsPage title={title} hint={hint} action={action}>
      <form onSubmit={submit} noValidate={noValidate} className="flex flex-col gap-4">
        <fieldset className="flex min-w-0 flex-col gap-6" disabled={!canSave || isPending}>
          {cards ? children : <Container className="flex flex-col gap-4">{children}</Container>}
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2">
          {canSave && extra ? <div className="me-auto flex gap-2">{extra}</div> : null}
          <Button
            type="button"
            variant="secondary"
            disabled={isPending}
            onClick={() => void navigate({ to: closeTo })}
          >
            {canSave ? m.cancel() : m.go_back()}
          </Button>
          {canSave ? (
            <Button type="submit" disabled={saveDisabled} isLoading={isPending}>
              {saveLabel}
            </Button>
          ) : null}
        </div>
      </form>
    </SettingsPage>
  )
}
