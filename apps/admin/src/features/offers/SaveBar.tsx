import { Alert, Button } from "@openmers/ui"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { OfferDraft } from "./useOfferDraft"

/** Lies over the top of the page while something is not saved, so nothing below it moves. */
export function SaveBar({ draft }: { draft: OfferDraft }) {
  const { dirty, save, discard } = draft
  return (
    <div className="sticky top-14 z-30 h-0">
      {dirty ? (
        <div className="absolute inset-x-0 -top-12 flex flex-col gap-2">
          <div className="squircle flex h-10 items-center gap-2 rounded-(--radius-card) bg-chrome px-3 text-chrome-foreground text-sm shadow-lg">
            <span aria-hidden className="size-2 rounded-full bg-caution-icon" />
            <span className="me-auto font-medium" role="status">
              {m.offers_unsaved()}
            </span>
            <Button type="button" size="small" variant="secondary" onClick={discard}>
              {m.discard()}
            </Button>
            <Button type="submit" size="small" variant="secondary" isLoading={save.isPending}>
              {m.save()}
            </Button>
          </div>
          {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
        </div>
      ) : null}
    </div>
  )
}
