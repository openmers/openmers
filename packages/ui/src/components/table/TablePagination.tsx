import { Minus } from "lucide-react"
import type { ComponentProps } from "react"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"
import { Button } from "../button"

type Props = ComponentProps<"div"> & {
  count: number
  pageSize: number
  pageIndex: number
  pageCount: number
  canPreviousPage: boolean
  canNextPage: boolean
  translations?: {
    of?: string
    results?: string
    pages?: string
    prev?: string
    next?: string
  }
  previousPage: () => void
  nextPage: () => void
}

export function TablePagination({
  className,
  count,
  pageSize,
  pageCount,
  pageIndex,
  canPreviousPage,
  canNextPage,
  nextPage,
  previousPage,
  translations = {
    of: m.of(),
    results: m.results(),
    pages: m.pages(),
    prev: m.prev(),
    next: m.next(),
  },
  ...rest
}: Props) {
  const from = count === 0 ? count : pageIndex * pageSize + 1
  const to = Math.min(count, (pageIndex + 1) * pageSize)

  return (
    <div
      className={cn(
        "flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-muted-foreground tabular-nums",
        className,
      )}
      {...rest}
    >
      <div className="inline-flex items-center gap-1">
        <p>{from}</p>
        <Minus className="size-3" aria-hidden="true" />
        <p>{`${to} ${translations.of} ${count} ${translations.results}`}</p>
      </div>
      <div className="flex items-center gap-1.5">
        <p className="px-1.5">
          {`${pageIndex + 1} ${translations.of} ${Math.max(pageCount, 1)} ${translations.pages}`}
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={previousPage}
          disabled={!canPreviousPage}
        >
          {translations.prev}
        </Button>
        <Button type="button" variant="secondary" onClick={nextPage} disabled={!canNextPage}>
          {translations.next}
        </Button>
      </div>
    </div>
  )
}
