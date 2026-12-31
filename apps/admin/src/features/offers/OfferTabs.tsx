import { cn } from "@openmers/ui"
import type { LucideIcon } from "@openmers/ui/icons"

export type TabItem<T extends string> = { id: T; label: string; icon: LucideIcon }

/** The parts of an editor, over the whole width of what they switch. */
export function OfferTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string
  tabs: readonly TabItem<T>[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <nav
      aria-label={label}
      className="squircle flex overflow-x-auto rounded-(--radius-card) bg-muted p-1"
    >
      {tabs.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={value === id ? "true" : undefined}
          onClick={() => onChange(id)}
          className={cn(
            "squircle flex h-8 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-(--radius-item) px-3 text-sm outline-ring focus-visible:outline-2",
            value === id
              ? "bg-card font-medium shadow-(--elevation-knob)"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon aria-hidden className="size-4" />
          {label}
        </button>
      ))}
    </nav>
  )
}
