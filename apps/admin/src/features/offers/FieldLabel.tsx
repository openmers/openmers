import { Label, Tooltip } from "@openmers/ui"
import { Info } from "@openmers/ui/icons"

/** What a setting is called; what there is to know about it waits behind a small sign. */
export function FieldLabel({ id, label, hint }: { id: string; label: string; hint?: string }) {
  return (
    <span className="flex min-h-5 items-center gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <HintSign hint={hint} />
    </span>
  )
}

export function HintSign({ hint }: { hint?: string }) {
  if (!hint) return null
  return (
    <Tooltip content={hint} maxWidth={280} asChild>
      <button
        type="button"
        aria-label={hint}
        className="cursor-help rounded-full text-muted-foreground outline-ring hover:text-foreground focus-visible:outline-2"
      >
        <Info aria-hidden className="size-3.5" />
      </button>
    </Tooltip>
  )
}
