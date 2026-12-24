import type { ComponentProps } from "react"
import { AvatarFallback, AvatarImage, avatarTone, Avatar as BaseAvatar } from "../../ui/avatar"

const sizes = {
  "2xsmall": "sm",
  xsmall: "sm",
  small: "default",
  base: "default",
  large: "lg",
  xlarge: "lg",
} as const

type Props = Omit<ComponentProps<typeof BaseAvatar>, "children" | "size"> & {
  src?: string
  /** One or two letters; also picks the colour. */
  fallback: string
  size?: keyof typeof sizes
}

export function Avatar({ src, fallback, size = "base", ...rest }: Props) {
  return (
    <BaseAvatar size={sizes[size]} {...rest}>
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback tone={avatarTone(fallback)}>{fallback}</AvatarFallback>
    </BaseAvatar>
  )
}
