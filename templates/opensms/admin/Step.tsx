import { Container, cn, Heading } from "@openmers/ui"
import { Check } from "@openmers/ui/icons"
import type { ReactNode } from "react"

/** A step of the setup; its number becomes a tick once it is done. */
export function Step(props: { n: number; done: boolean; title: string; children: ReactNode }) {
  const { n, done, title, children } = props
  return (
    <Container className="flex gap-4">
      <span
        aria-hidden="true"
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full border text-sm font-medium [&_svg]:size-4",
          done
            ? "border-primary bg-primary text-primary-foreground"
            : "border-border text-muted-foreground",
        )}
      >
        {done ? <Check /> : n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <Heading level="h2">{title}</Heading>
        {children}
      </div>
    </Container>
  )
}
