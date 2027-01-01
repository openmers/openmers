import { ArrowLeftToLine, Plus, Trash2 } from "lucide-react"
import { type ComponentProps, type ReactNode, useId, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"
import { Button } from "../button"
import { Checkbox } from "../checkbox"
import { Dropzone } from "../dropzone"
import { moved } from "./moved"

export type MediaItem = {
  id: string
  src: string
  alt: string
  /** A film: it plays while the pointer is on it. */
  video?: boolean
}

/** Ordered pictures and films of one thing; the first is the cover. Drag to sort, tick to remove. */
export function MediaGallery<T extends MediaItem>({
  className,
  items,
  onItemsChange,
  onAdd,
  onReject,
  accept = "image/*",
  disabled = false,
  actions,
  title,
  ...props
}: Omit<ComponentProps<"div">, "children" | "title"> & {
  items: T[]
  /** Runs once after a move or a removal. Without it the gallery only shows. */
  onItemsChange?: (items: T[]) => void
  /** Shows the tile that adds. Upload the files, then put them in `items`. */
  onAdd?: (files: File[]) => void
  onReject?: (files: File[]) => void
  accept?: string
  /** While a change is being stored. */
  disabled?: boolean
  /** Stands above in place of the number of files. */
  title?: string
  /** At the end of the line above. */
  actions?: ReactNode
}) {
  const [picked, setPicked] = useState<string[]>([])
  const [drag, setDrag] = useState<{ id: string; order: T[] } | null>(null)
  const [message, setMessage] = useState("")
  const helpId = useId()
  const canChange = Boolean(onItemsChange) && !disabled
  const shown = drag?.order ?? items
  // An item can be removed from outside: its tick goes with it.
  const selected = picked.filter((id) => items.some((item) => item.id === id))

  function move(id: string, to: number) {
    const next = moved(items, id, to)
    if (next === items) return
    onItemsChange?.(next)
    const alt = items.find((item) => item.id === id)?.alt ?? ""
    setMessage(m.media_moved({ name: alt, position: to + 1, total: items.length }))
  }

  return (
    <div data-slot="media-gallery" className={cn("w-full text-sm", className)} {...props}>
      <div className="mb-2 flex min-h-7 flex-wrap items-center justify-between gap-2">
        <span className={selected.length > 0 ? "" : "text-muted-foreground"}>
          {selected.length > 0
            ? m.media_selected({ count: selected.length })
            : (title ??
              (items.length === 1 ? m.media_one_file() : m.media_files({ count: items.length })))}
        </span>
        <div className="flex items-center gap-1">
          {selected.length > 0 && onItemsChange ? (
            <>
              {selected.length === 1 && selected[0] !== items[0]?.id ? (
                <Button
                  type="button"
                  size="small"
                  variant="transparent"
                  disabled={disabled}
                  onClick={() => {
                    move(selected[0] as string, 0)
                    setPicked([])
                  }}
                >
                  <ArrowLeftToLine aria-hidden />
                  {m.media_make_cover()}
                </Button>
              ) : null}
              <Button
                type="button"
                size="small"
                variant="transparent"
                className="text-destructive hover:text-destructive"
                disabled={disabled}
                onClick={() => {
                  onItemsChange(items.filter((item) => !selected.includes(item.id)))
                  setPicked([])
                }}
              >
                <Trash2 aria-hidden />
                {m.remove()}
              </Button>
            </>
          ) : (
            actions
          )}
        </div>
      </div>

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2">
        {shown.map((item, index) => {
          const on = selected.includes(item.id)
          return (
            <li
              key={item.id}
              draggable={canChange}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move"
                event.dataTransfer.setData("text/plain", item.id)
                setDrag({ id: item.id, order: items })
              }}
              onDragOver={(event) => {
                if (drag) event.preventDefault()
              }}
              onDragEnter={() =>
                setDrag((now) => now && { ...now, order: moved(now.order, now.id, index) })
              }
              onDrop={(event) => event.preventDefault()}
              onDragEnd={(event) => {
                setDrag(null)
                // "none": let go outside or stopped with Escape
                if (!drag || event.dataTransfer.dropEffect === "none") return
                move(
                  drag.id,
                  drag.order.findIndex((entry) => entry.id === drag.id),
                )
              }}
              className={cn(
                "group/media relative aspect-square first:col-span-2 first:row-span-2",
                drag?.id === item.id && "opacity-40",
              )}
            >
              <button
                type="button"
                aria-label={m.media_position({ name: item.alt, position: index + 1 })}
                aria-describedby={canChange ? helpId : undefined}
                onKeyDown={(event) => {
                  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
                  if (!event.altKey || !step || !canChange) return
                  event.preventDefault()
                  move(item.id, index + step)
                }}
                className={cn(
                  "squircle relative block size-full overflow-hidden rounded-(--radius-control) bg-muted outline-none after:absolute after:inset-0 after:rounded-[inherit] after:inset-ring after:inset-ring-black/10 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid focus-visible:outline-offset-1 dark:after:inset-ring-white/10",
                  canChange ? "cursor-grab active:cursor-grabbing" : "cursor-default",
                )}
              >
                {item.video ? (
                  <video
                    src={item.src}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    onPointerEnter={(event) => void event.currentTarget.play().catch(() => {})}
                    onPointerLeave={(event) => event.currentTarget.pause()}
                    className={cn("size-full object-cover", on && "opacity-60")}
                  />
                ) : (
                  <img
                    src={item.src}
                    alt=""
                    draggable={false}
                    className={cn("size-full object-cover", on && "opacity-60")}
                  />
                )}
              </button>
              {onItemsChange ? (
                <Checkbox
                  aria-label={m.media_select({ name: item.alt })}
                  checked={on}
                  disabled={disabled}
                  onCheckedChange={(checked) =>
                    setPicked(
                      checked ? [...selected, item.id] : selected.filter((id) => id !== item.id),
                    )
                  }
                  className={cn(
                    "absolute! start-2 top-2 group-focus-within/media:opacity-100 group-hover/media:opacity-100 pointer-coarse:opacity-100",
                    selected.length > 0 ? "opacity-100" : "opacity-0",
                  )}
                />
              ) : null}
            </li>
          )
        })}
        {onAdd ? (
          <li className="aspect-square">
            <Dropzone
              accept={accept}
              disabled={disabled}
              aria-label={m.media_add()}
              onFiles={onAdd}
              onReject={onReject}
              className="size-full min-h-0 rounded-(--radius-control) border border-border border-dashed bg-transparent shadow-none hover:bg-muted"
            >
              <Plus aria-hidden className="size-4" />
            </Dropzone>
          </li>
        ) : null}
      </ul>
      <p id={helpId} hidden>
        {m.media_move_help()}
      </p>
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
    </div>
  )
}
