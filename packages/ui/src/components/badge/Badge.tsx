import type { ComponentProps } from "react"
import { Badge as BaseBadge } from "../../ui/badge"

export const BADGE_COLORS = {
  grey: "secondary",
  green: "success",
  yellow: "caution",
  orange: "warning",
  red: "destructive",
  blue: "info",
  purple: "magic",
} as const

export type BadgeColor = keyof typeof BADGE_COLORS

type Props = Omit<ComponentProps<"span">, "color"> & {
  color?: BadgeColor
  /** An empty, half or full mark before the label: how far along the thing is. */
  progress?: ComponentProps<typeof BaseBadge>["progress"]
}

export function Badge({ color = "grey", ...rest }: Props) {
  return <BaseBadge variant={BADGE_COLORS[color]} {...rest} />
}
