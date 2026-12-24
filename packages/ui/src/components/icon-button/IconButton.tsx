import type { ComponentProps } from "react"
import { Button as BaseButton } from "../../ui/button"

const variants = { primary: "outline", transparent: "ghost" } as const
const sizes = {
  "2xsmall": "icon-xs",
  xsmall: "icon-sm",
  small: "icon",
  base: "icon",
  large: "icon-lg",
  xlarge: "icon-lg",
} as const

type Props = ComponentProps<"button"> & {
  variant?: keyof typeof variants
  size?: keyof typeof sizes
  isLoading?: boolean
}

export function IconButton({ variant = "primary", size = "base", isLoading, ...rest }: Props) {
  return <BaseButton variant={variants[variant]} size={sizes[size]} loading={isLoading} {...rest} />
}
