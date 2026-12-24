import { Popover as PopoverPrimitive } from "radix-ui"
import type { ComponentProps } from "react"
import { PopoverContent as BaseContent } from "../../ui/popover"
import { Separator } from "../../ui/separator"
import { cn } from "../../utils/cn"

export { Popover, PopoverAnchor, PopoverTrigger } from "../../ui/popover"
export const PopoverClose = PopoverPrimitive.Close

/** A plain floating box: no padding or gaps between its parts beyond a thin edge. */
export function PopoverContent({ className, ...rest }: ComponentProps<typeof BaseContent>) {
  return (
    <BaseContent
      side="bottom"
      align="start"
      className={cn(
        "block max-h-(--radix-popover-content-available-height) w-auto min-w-55 overflow-x-hidden overflow-y-auto p-1",
        className,
      )}
      {...rest}
    />
  )
}

export function PopoverSeparator({ className, ...rest }: ComponentProps<typeof Separator>) {
  return <Separator className={cn("-mx-1 my-1 w-auto!", className)} {...rest} />
}
