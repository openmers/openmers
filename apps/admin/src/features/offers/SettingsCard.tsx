import { Container, Text } from "@openmers/ui"
import type { LucideIcon } from "@openmers/ui/icons"
import type { ReactNode } from "react"

/** One card of an editor: a sign, what it is about, and the settings below a line. */
export function SettingsCard({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <section aria-label={title}>
      <Container className="flex flex-col gap-4">
        <div className="flex items-center gap-3 border-b pb-4">
          <span className="squircle grid size-9 shrink-0 place-items-center rounded-(--radius-item) bg-muted text-muted-foreground">
            <Icon aria-hidden className="size-4" />
          </span>
          <div className="flex min-w-0 flex-col">
            <h2 className="font-medium text-sm">{title}</h2>
            {hint ? (
              <Text size="small" className="text-muted-foreground">
                {hint}
              </Text>
            ) : null}
          </div>
        </div>
        {children}
      </Container>
    </section>
  )
}
