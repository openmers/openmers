import {
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@openmers/ui"
import type { ReactNode } from "react"
import { m } from "../paraglide/messages.js"

/** A form that comes up from below over the page it belongs to; that page keeps what was typed. */
export function FormSheet({
  open,
  title,
  saveLabel = m.save(),
  canSave,
  isPending = false,
  onSave,
  onClose,
  children,
}: {
  open: boolean
  title: string
  saveLabel?: string
  canSave: boolean
  isPending?: boolean
  onSave: () => void
  onClose: () => void
  children: ReactNode
}) {
  return (
    <Drawer open={open} onOpenChange={(next) => !next && onClose()}>
      <DrawerContent side="bottom" aria-describedby={undefined}>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            // in React it stands inside the page's own form
            event.stopPropagation()
            if (canSave) onSave()
          }}
        >
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </DrawerHeader>
          <DrawerBody>
            <fieldset
              disabled={isPending}
              className="mx-auto flex w-full min-w-0 max-w-2xl flex-col gap-4 pb-6"
            >
              {children}
            </fieldset>
          </DrawerBody>
          <DrawerFooter>
            <Button type="button" variant="secondary" disabled={isPending} onClick={onClose}>
              {m.cancel()}
            </Button>
            <Button type="submit" disabled={!canSave} isLoading={isPending}>
              {saveLabel}
            </Button>
          </DrawerFooter>
        </form>
      </DrawerContent>
    </Drawer>
  )
}
