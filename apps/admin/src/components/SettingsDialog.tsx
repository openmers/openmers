import {
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
} from "@openmers/ui"
import { type LinkProps, useNavigate } from "@tanstack/react-router"
import type { FormEvent, ReactNode } from "react"
import { useUnsavedGuard } from "../lib/useUnsavedGuard"
import { m } from "../paraglide/messages.js"

type Props = {
  title: string
  /** The page under the dialog. */
  closeTo: LinkProps["to"]
  canSave: boolean
  dirty: boolean
  isPending: boolean
  onSave: () => void
  /** Actions at the start of the footer, such as deleting the record. */
  extra?: ReactNode
  children: ReactNode
}

/** One part of a settings page over it, as its own address. */
export function SettingsDialog({
  title,
  closeTo,
  canSave,
  dirty,
  isPending,
  onSave,
  extra,
  children,
}: Props) {
  const navigate = useNavigate()
  useUnsavedGuard(dirty, m.your_changes_have_not_been_saved())
  const close = () => void navigate({ to: closeTo })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSave()
  }

  return (
    <FocusModal open onOpenChange={(open) => !open && close()}>
      <FocusModalContent aria-describedby={undefined}>
        <FocusModalHeader>
          <FocusModalTitle>{title}</FocusModalTitle>
        </FocusModalHeader>
        <form onSubmit={submit}>
          <FocusModalBody>
            <fieldset className="flex flex-col gap-4" disabled={!canSave || isPending}>
              {children}
            </fieldset>
          </FocusModalBody>
          <FocusModalFooter>
            {canSave && extra ? <div className="me-auto flex gap-2">{extra}</div> : null}
            <Button type="button" variant="secondary" disabled={isPending} onClick={close}>
              {canSave ? m.cancel() : m.close()}
            </Button>
            {canSave ? (
              <Button type="submit" disabled={!dirty} isLoading={isPending}>
                {m.save()}
              </Button>
            ) : null}
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
