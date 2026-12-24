import { Text } from "@openmers/ui"
import { ChevronRight } from "@openmers/ui/icons"

/** What a ready-made text is and is not. */
export function PolicyDisclaimer() {
  return (
    <details className="group flex-1">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-sm text-muted-foreground">
        <span>
          Our texts are not legal advice. By using one you accept the{" "}
          <span className="text-fg-interactive">disclaimer</span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 group-open:rotate-90" />
      </summary>
      <Text size="small" className="pt-2 text-muted-foreground">
        The text is general information and may not cover your products, your country or the latest
        change in the law. You are responsible for what you publish: read it, change what does not
        fit, and have a lawyer check it when in doubt.
      </Text>
    </details>
  )
}
