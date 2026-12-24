import { Button } from "@openmers/ui"
import type { useCursorPages } from "../lib/useCursorPages"
import { m } from "../paraglide/messages.js"

/** Previous and next under a list that is not a table; nothing while one page holds it all. */
export function CursorPager({
  pages,
  nextCursor,
}: {
  pages: ReturnType<typeof useCursorPages>
  nextCursor: string | null | undefined
}) {
  const { state, onPaginationChange } = pages.pagination(nextCursor)
  if (state.pageIndex === 0 && !nextCursor) return null
  const go = (step: number) => onPaginationChange({ pageIndex: state.pageIndex + step })
  return (
    <div className="flex justify-end gap-2">
      <Button
        type="button"
        size="small"
        variant="secondary"
        disabled={state.pageIndex === 0}
        onClick={() => go(-1)}
      >
        {m.previous()}
      </Button>
      <Button
        type="button"
        size="small"
        variant="secondary"
        disabled={!nextCursor}
        onClick={() => go(1)}
      >
        {m.next()}
      </Button>
    </div>
  )
}
