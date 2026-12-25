import type { ComponentType, ReactNode } from "react"
import { cn } from "../../utils/cn"
import { Text } from "../text"

type Props = {
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  title: ReactNode
  /** What belongs here, or what to do next. */
  description?: ReactNode
  /** The way on: a button, or a few choices. */
  children?: ReactNode
  className?: string
}

/** What a list says, and offers, while it has nothing in it. */
export function Empty({ icon: Icon, title, description, children, className }: Props) {
  return (
    <div
      className={cn(
        "flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-4 p-8 text-center text-balance",
        className,
      )}
    >
      <div className="flex max-w-sm flex-col items-center gap-1">
        {Icon ? (
          <span className="squircle mb-2 flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <Icon aria-hidden className="size-5" />
          </span>
        ) : null}
        <Text size="large" weight="plus">
          {title}
        </Text>
        {description ? <Text className="text-muted-foreground">{description}</Text> : null}
      </div>
      {children}
    </div>
  )
}
