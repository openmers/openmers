import { cn } from "@openmers/ui"
import { Monitor, Smartphone } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"

type Device = "desktop" | "mobile"
const DEVICES = [
  { id: "desktop", icon: Monitor, label: m.desktop() },
  { id: "mobile", icon: Smartphone, label: m.mobile() },
] as const

export function DeviceSwitch({
  value,
  onChange,
}: {
  value: Device
  onChange: (value: Device) => void
}) {
  return (
    <div className="flex rounded-(--radius-control) bg-muted p-0.5">
      {DEVICES.map(({ id, icon: Icon, label }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "grid h-7 w-8 cursor-pointer place-items-center rounded-(--radius-inner) outline-ring focus-visible:outline-2",
            value === id
              ? "bg-background shadow-(--elevation-knob)"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon aria-hidden className="size-4" />
        </button>
      ))}
    </div>
  )
}
