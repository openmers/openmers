import type { ComponentProps } from "react"
import { type Button, buttonVariants as baseVariants } from "../../ui/button"

type Base = ComponentProps<typeof Button>

export const BUTTON_VARIANTS = {
  primary: "default",
  secondary: "outline",
  transparent: "ghost",
  danger: "destructive",
} as const satisfies Record<string, Base["variant"]>

export const BUTTON_SIZES = {
  small: "default",
  base: "default",
  large: "lg",
  xlarge: "lg",
} as const satisfies Record<string, Base["size"]>

export type ButtonVariants = {
  variant?: keyof typeof BUTTON_VARIANTS
  size?: keyof typeof BUTTON_SIZES
}

/** The button look for an element that is not a `<button>`, e.g. a router link. */
export function buttonVariants({ variant = "primary", size = "base" }: ButtonVariants = {}) {
  return baseVariants({ variant: BUTTON_VARIANTS[variant], size: BUTTON_SIZES[size] })
}
