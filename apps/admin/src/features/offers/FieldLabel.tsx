import { Label, Tooltip } from "@openmers/ui"
import { Info } from "@openmers/ui/icons"

/** What a setting is called; what there is to know about it waits behind a small sign. */
export function FieldLabel({ id, label, hint }: { id: string; label: string; hint?: string }) {
  return (
    <span className="leading-5">
      <Label htmlFor={id} className="inline">
        {label}
      </Label>{" "}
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
        className="ms-0.5 cursor-help rounded-full text-muted-foreground outline-ring hover:text-foreground focus-visible:outline-2"
      >
        <Info aria-hidden className="inline size-3.5 align-text-bottom" />
      </button>
    </Tooltip>
  )
}
