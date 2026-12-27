import { Image } from "@openmers/ui/icons"

/** The small picture before a record's name; an icon when it has none. */
export function RecordImage({ url }: { url: string | null }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
      {url ? (
        <img src={url} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <Image aria-hidden="true" className="size-4 text-muted-foreground" />
      )}
    </span>
  )
}
