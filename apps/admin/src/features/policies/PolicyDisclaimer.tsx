import { Text } from "@openmers/ui"
import { ChevronRight } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"

/** What a ready-made text is and is not. */
export function PolicyDisclaimer() {
  return (
    <details className="group flex-1">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-sm text-muted-foreground">
        <span>
          {m.our_texts_are_not_legal_advice_by_using()}{" "}
          <span className="text-link">{m.disclaimer()}</span>
        </span>
        <ChevronRight aria-hidden className="size-4 shrink-0 group-open:rotate-90" />
      </summary>
      <Text size="small" className="pt-2 text-muted-foreground">
        {m.the_text_is_general_information_and_may_not()}
      </Text>
    </details>
  )
}
