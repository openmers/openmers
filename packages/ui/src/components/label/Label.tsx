import type { ComponentProps } from "react"
import { Label as BaseLabel } from "../../ui/label"
import { cn } from "../../utils/cn"

const sizes = { xsmall: "text-xs", small: "text-xs", base: "text-sm", large: "text-base" }

type Props = ComponentProps<typeof BaseLabel> & { size?: keyof typeof sizes }

export function Label({ size = "base", className, ...rest }: Props) {
  return <BaseLabel className={cn(sizes[size], "leading-5", className)} {...rest} />
}
