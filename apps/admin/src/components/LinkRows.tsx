import { Text } from "@openmers/ui"
import { ChevronRight } from "@openmers/ui/icons"
import { Link, type LinkProps } from "@tanstack/react-router"
import type { ComponentType, ReactNode } from "react"

export const rowCardClass =
  "overflow-hidden squircle rounded-(--radius-card) bg-card shadow-(--elevation-card)"

/** Card whose rows each open a page of their own. */
export function LinkRows({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className={rowCardClass}>
      {children}
    </ul>
  )
}

type Props = {
  link: LinkProps
  title: string
  hint?: ReactNode
  icon?: ComponentType<{ className?: string; "aria-hidden"?: boolean }>
  /** Badges, or a switch that works without opening the page. */
  end?: ReactNode
}

/** One row: the whole of it is the link, except for controls in `end`. */
export function LinkRow({ link, title, hint, icon: Icon, end }: Props) {
  return (
    <li className="group relative flex items-center gap-3 px-4 focus-within:bg-muted hover:bg-muted">
      {Icon ? <Icon aria-hidden className="shrink-0 text-muted-foreground" /> : null}
      <div className="flex min-w-0 flex-1 items-center gap-3 border-b border-border py-3 group-last:border-b-0">
        <div className="flex min-w-0 flex-1 flex-col">
          <Link {...link} className="text-sm outline-none after:absolute after:inset-0">
            {title}
          </Link>
          {hint ? (
            <Text size="small" className="text-muted-foreground">
              {hint}
            </Text>
          ) : null}
        </div>
        {end ? <div className="relative z-10 flex items-center gap-2">{end}</div> : null}
        <ChevronRight aria-hidden className="size-4 shrink-0 rtl:rotate-180" />
      </div>
    </li>
  )
}
