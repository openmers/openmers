import type { ComponentProps } from "react"
import { cn } from "../../utils/cn"
import { type HintVariants, hintVariants } from "./variants"

type Props = ComponentProps<"span"> & HintVariants

export function Hint({ className, variant = "info", ...rest }: Props) {
  return <span className={cn(hintVariants({ variant }), className)} {...rest} />
}
