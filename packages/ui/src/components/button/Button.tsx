import type { ComponentProps } from "react"
import { Button as BaseButton } from "../../ui/button"
import { BUTTON_SIZES, BUTTON_VARIANTS, type ButtonVariants } from "./variants"

type Props = ComponentProps<"button"> & ButtonVariants & { isLoading?: boolean }

export function Button({ variant = "primary", size = "base", isLoading, ...rest }: Props) {
  return (
    <BaseButton
      variant={BUTTON_VARIANTS[variant]}
      size={BUTTON_SIZES[size]}
      loading={isLoading}
      {...rest}
    />
  )
}
