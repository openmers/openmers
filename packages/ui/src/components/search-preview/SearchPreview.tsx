import type { ComponentProps } from "react"
import { cn } from "../../utils/cn"

/** How a page may look in search results. */
export function SearchPreview({
  className,
  siteName,
  url,
  title,
  description,
  emptyText,
  ...props
}: Omit<ComponentProps<"div">, "title" | "children"> & {
  siteName: string
  /** Shown as a path: `shop.example › products › red-mug`. */
  url: string
  title?: string
  description?: string
  /** Shown while there is no title. */
  emptyText: string
}) {
  return (
    <div
      data-slot="search-preview"
      className={cn("squircle w-full rounded-(--radius-popover) bg-muted p-4 text-sm", className)}
      {...props}
    >
      {title ? (
        <>
          <p>{siteName}</p>
          <p className="truncate text-muted-foreground text-xs" dir="ltr">
            {url
              .replace(/^https?:\/\//, "")
              .replace(/\/$/, "")
              .replaceAll("/", " › ")}
          </p>
          <p className="mt-1 line-clamp-1 text-lg/6 text-link">{title}</p>
          {description ? (
            <p className="mt-0.5 line-clamp-2 text-muted-foreground">{description}</p>
          ) : null}
        </>
      ) : (
        <p className="text-muted-foreground">{emptyText}</p>
      )}
    </div>
  )
}
