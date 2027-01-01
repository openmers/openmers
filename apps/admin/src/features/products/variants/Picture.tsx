import { cn } from "@openmers/ui"
import { Image } from "@openmers/ui/icons"

/** A variant's picture on a small white tile. */
export function Picture({ url, size = "small" }: { url: string | null; size?: "small" | "large" }) {
  return (
    <span
      className={cn(
        "squircle flex shrink-0 items-center justify-center overflow-hidden bg-muted p-0.5 shadow-(--elevation-input)",
        size === "large" ? "size-15 rounded-(--radius-control)" : "size-9 rounded-(--radius-inner)",
      )}
    >
      {url ? (
        <img
          src={url}
          alt=""
          loading="lazy"
          className="size-full rounded-(--radius-inner) object-cover"
        />
      ) : (
        <Image aria-hidden className="size-4 text-muted-foreground" />
      )}
    </span>
  )
}
