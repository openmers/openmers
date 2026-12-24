import type { ComponentProps } from "react"
import {
  DropdownMenuContent as BaseContent,
  DropdownMenuPortal,
  DropdownMenuShortcut,
} from "../../ui/dropdown-menu"
import { DropdownMenuSubContent as BaseSubContent } from "../../ui/dropdown-menu-sub"
import { cn } from "../../utils/cn"

export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "../../ui/dropdown-menu"
export { DropdownMenuSub, DropdownMenuSubTrigger } from "../../ui/dropdown-menu-sub"
export const DropdownMenuHint = DropdownMenuShortcut

/** As wide as its longest item; the trigger is often just an icon. */
export function DropdownMenuContent({ className, ...rest }: ComponentProps<typeof BaseContent>) {
  return (
    <BaseContent
      align="center"
      collisionPadding={8}
      className={cn("w-auto min-w-48", className)}
      {...rest}
    />
  )
}

export function DropdownMenuSubContent(props: ComponentProps<typeof BaseSubContent>) {
  return (
    <DropdownMenuPortal>
      <BaseSubContent collisionPadding={8} {...props} />
    </DropdownMenuPortal>
  )
}
