import { cn } from "@openmers/ui"
import { Check } from "@openmers/ui/icons"

/** Number of a step in front of its title; a tick once it is done. */
export function StepMark({ n, done }: { n: number; done: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-7 shrink-0 place-items-center self-start rounded-full border text-sm font-medium [&_svg]:size-4",
        done
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border text-muted-foreground",
      )}
    >
      {done ? <Check /> : n}
    </span>
  )
}
