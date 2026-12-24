import { Button, buttonVariants, Input } from "@openmers/ui"
import { ArrowLeft, ExternalLink, RotateCw } from "@openmers/ui/icons"
import { type FormEvent, type ReactNode, useState } from "react"
import { m } from "../../paraglide/messages.js"

type Props = {
  /** Accessible name of the address field. */
  label: string
  /** Current route shown in the address field. */
  path: string
  onGo: (path: string) => void
  onReload: () => void
  onBack?: () => void
  /** Absolute or same-origin URL opened by "Open in new tab". */
  openHref: string
  children?: ReactNode
}

/** Route bar above a workspace iframe: back, reload, address field, open in new tab. */
export function FrameToolbar({ label, path, onGo, onReload, onBack, openHref, children }: Props) {
  const [draft, setDraft] = useState(path)
  const [shown, setShown] = useState(path)
  if (shown !== path) {
    setShown(path)
    setDraft(path)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    const next = draft.trim()
    onGo(next.startsWith("/") ? next : `/${next}`)
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      {onBack && (
        <Button type="button" size="small" variant="transparent" onClick={onBack}>
          <ArrowLeft aria-hidden className="size-4" />
          {m.back()}
        </Button>
      )}
      <Button type="button" size="small" variant="transparent" onClick={onReload}>
        <RotateCw aria-hidden className="size-4" />
        {m.reload()}
      </Button>
      <form onSubmit={submit} className="min-w-0 flex-1 max-md:order-last max-md:basis-full">
        <Input
          aria-label={label}
          size="small"
          maxLength={2048}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
      </form>
      {children}
      <a
        href={openHref}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ size: "small", variant: "transparent" })}
      >
        <ExternalLink aria-hidden className="size-4" />
        {m.open_in_new_tab()}
      </a>
    </div>
  )
}
