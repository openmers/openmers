import {
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
} from "@openmers/ui"
import { useNavigate } from "@tanstack/react-router"
import type { FormEvent, ReactNode } from "react"
import { usePermissions } from "../../lib/permissions"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import { STORE_SECTIONS, type StoreSection } from "./storeSections"

type Props = {
  section: StoreSection
  dirty: boolean
  isPending: boolean
  onSave: () => void
  children: ReactNode
}

/** One part of the store details over the page, as its own address. */
export function StoreDialog({ section, dirty, isPending, onSave, children }: Props) {
  const navigate = useNavigate()
  const canSave = usePermissions().can("settings:write")
  useUnsavedGuard(dirty, m.your_changes_have_not_been_saved())
  const close = () => void navigate({ to: "/settings/store" })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSave()
  }

  return (
    <FocusModal open onOpenChange={(open) => !open && close()}>
      <FocusModalContent aria-describedby={undefined}>
        <FocusModalHeader>
          <FocusModalTitle>{STORE_SECTIONS[section]}</FocusModalTitle>
        </FocusModalHeader>
        <form onSubmit={submit}>
          <FocusModalBody>
            <fieldset className="flex flex-col gap-4" disabled={!canSave || isPending}>
              {children}
            </fieldset>
          </FocusModalBody>
          <FocusModalFooter>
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
