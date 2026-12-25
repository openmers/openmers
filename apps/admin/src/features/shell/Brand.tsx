import { cn, Text } from "@openmers/ui"
import logo from "../../assets/logo.png"
import { m } from "../../paraglide/messages.js"

/** Logo and name of the panel; on the narrow rail the name is only for screen readers. */
export function Brand({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <img src={logo} alt="" width={24} height={24} className="size-6 shrink-0" />
      <Text size="small" weight="plus" className={cn(compact && "sr-only")}>
        {m.openmers()}
      </Text>
    </div>
  )
}
