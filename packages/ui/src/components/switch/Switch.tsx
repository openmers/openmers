import type { ComponentProps } from "react"
import { Switch as BaseSwitch } from "../../ui/switch"

type Props = Omit<ComponentProps<typeof BaseSwitch>, "size"> & { size?: "small" | "base" }

export function Switch({ size = "base", ...rest }: Props) {
  return <BaseSwitch size={size === "small" ? "sm" : "default"} {...rest} />
}
