import { StatusBadge, Text } from "@openmers/ui"
import { dateInput } from "../lib/dateInput"
import { m } from "../paraglide/messages.js"

/** "Scheduled" with its time, for records that go live by themselves. */
export function ScheduledBadge({ at }: { at: number }) {
  return (
    <div className="flex items-center gap-2">
      <StatusBadge color="orange">{m.scheduled()}</StatusBadge>
      <Text size="small" className="whitespace-nowrap text-muted-foreground">
        {dateInput(at).replace("T", " ")}
      </Text>
    </div>
  )
}
