import {
  Button,
  type MediaItem,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
  Text,
} from "@openmers/ui"
import { Image } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../../lib/api"
import { usePermissions } from "../../../lib/permissions"
import { m } from "../../../paraglide/messages.js"

/** Pictures that are already in the media library, newest first; a click adds one. */
export function LibraryPicker({
  taken,
  disabled,
  onPick,
}: {
  /** Ids that are on the product already. */
  taken: string[]
  disabled?: boolean
  onPick: (item: MediaItem) => void
}) {
  const { can } = usePermissions()
  const [open, setOpen] = useState(false)
  const query = useQuery({
    ...rpc.admin.media.list.queryOptions({ input: { limit: 100, mime: "image/" } }),
    enabled: open,
  })
  if (!can("media:read")) return null
  const offers = (query.data?.items ?? []).flatMap((item) =>
    item.image && !taken.includes(item.id)
      ? [{ id: item.id, src: item.image.url, alt: item.fileName ?? m.image() }]
      : [],
  )
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="small"
          variant="transparent"
          className="text-muted-foreground"
          disabled={disabled}
        >
          <Image aria-hidden />
          {m.media_library()}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-2">
        {offers.length > 0 ? (
          <ul className="grid max-h-72 grid-cols-4 gap-2 overflow-y-auto p-1">
            {offers.map((item) => (
              <li key={item.id} className="aspect-square">
                <button
                  type="button"
                  aria-label={item.alt}
                  title={item.alt}
                  disabled={disabled}
                  className="squircle size-full cursor-pointer overflow-hidden rounded-(--radius-control) bg-muted outline-ring hover:opacity-80 focus-visible:outline-2"
                  onClick={() => onPick(item)}
                >
                  <img src={item.src} alt="" loading="lazy" className="size-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        ) : query.isPending ? (
          <Skeleton className="h-20" />
        ) : (
          <Text size="small" className="p-2 text-muted-foreground">
            {m.nothing_found()}
          </Text>
        )}
      </PopoverContent>
    </Popover>
  )
}
