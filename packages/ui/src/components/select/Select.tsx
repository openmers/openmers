import { Select as SelectPrimitive } from "radix-ui"
import type { ComponentProps } from "react"
import { SelectContent as BaseContent, SelectTrigger as BaseTrigger } from "../../ui/select"
import { cn } from "../../utils/cn"
import { type SelectSize, SelectSizeContext, useSelectSize } from "./context"

export { SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectValue } from "../../ui/select"

export function Select({
  size = "base",
  ...rest
}: ComponentProps<typeof SelectPrimitive.Root> & { size?: SelectSize }) {
  return (
    <SelectSizeContext.Provider value={size}>
      <SelectPrimitive.Root {...rest} />
    </SelectSizeContext.Provider>
  )
}

export function SelectTrigger({
  className,
  ...rest
}: ComponentProps<typeof SelectPrimitive.Trigger>) {
  const size = useSelectSize()
  return (
    <BaseTrigger
      size={size === "small" ? "sm" : "default"}
      className={cn("w-full", className)}
      {...rest}
    />
  )
}

/** Opens under the field; long lists scroll. */
export function SelectContent(props: ComponentProps<typeof SelectPrimitive.Content>) {
  return <BaseContent position="popper" sideOffset={4} collisionPadding={8} {...props} />
}
