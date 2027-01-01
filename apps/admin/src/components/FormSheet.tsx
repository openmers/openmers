import { Button, Drawer, DrawerBody, DrawerContent, DrawerHeader, DrawerTitle } from "@openmers/ui"
import type { ReactNode } from "react"
import { m } from "../paraglide/messages.js"

/** The part of the admin beside the menu, which a form from below covers. */
export const SHEET_ROOM = "sheet-room"

/** A form that comes up from below over the page it belongs to; that page keeps what was typed. */
export function FormSheet({
  open,
  title,
  saveLabel = m.save(),
  dirty,
  canSave = true,
  isPending = false,
  onSave,
  onClose,
  children,
}: {
  open: boolean
  title: string
  saveLabel?: string
  /** Something was typed: the bar that saves it shows. */
  dirty: boolean
  canSave?: boolean
  isPending?: boolean
  onSave: () => void
  onClose: () => void
  children: ReactNode
}) {
  return (
    <Drawer open={open} onOpenChange={(next) => !next && onClose()}>
      <DrawerContent
        side="bottom"
        // the page under it steps back while this is there
        data-form-sheet={open || undefined}
        container={document.getElementById(SHEET_ROOM)}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          const first = (event.target as HTMLElement).querySelector("input")
          if (!first) return
          event.preventDefault()
          first.focus({ preventScroll: true })
        }}
      >
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            // in React it stands inside the page's own form
            event.stopPropagation()
            if (dirty && canSave) onSave()
          }}
        >
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </DrawerHeader>
          <DrawerBody>
            <fieldset
              disabled={isPending}
              className="mx-auto flex w-full min-w-0 max-w-4xl flex-col gap-6 pb-20"
            >
              {children}
            </fieldset>
          </DrawerBody>
          {dirty ? (
            <div className="absolute z-10 flex animate-in items-center gap-2 rounded-(--radius-control) bg-chrome p-1 ps-3 text-chrome-foreground text-sm shadow-lg fade-in-0 max-md:inset-x-4 max-md:bottom-4 md:top-3 md:left-1/2 md:-translate-x-1/2">
              <span className="me-auto whitespace-nowrap font-medium md:me-2" role="status">
                {m.offers_unsaved()}
              </span>
              <Button
                type="button"
                size="small"
                variant="secondary"
                className="bg-chrome-control text-chrome-foreground shadow-none hover:bg-chrome-control-hover"
                disabled={isPending}
                onClick={onClose}
              >
                {m.discard()}
              </Button>
              <Button
                type="submit"
                size="small"
                variant="secondary"
                disabled={!canSave}
                isLoading={isPending}
              >
                {saveLabel}
              </Button>
            </div>
          ) : null}
        </form>
      </DrawerContent>
    </Drawer>
  )
}
