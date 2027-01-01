import { X } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"
import { m } from "../../paraglide/messages.js"
import { SheetClose, SheetContent, SheetDescription, SheetFooter, SheetTitle } from "../../ui/sheet"
import { cn } from "../../utils/cn"
import { IconButton } from "../icon-button"

export {
  Sheet as Drawer,
  SheetClose as DrawerClose,
  SheetTrigger as DrawerTrigger,
} from "../../ui/sheet"

export const DrawerTitle = SheetTitle
export const DrawerDescription = SheetDescription

export function DrawerContent({ className, ...rest }: ComponentProps<typeof SheetContent>) {
  return (
    <SheetContent
      showCloseButton={false}
      className={cn(
        "max-w-140 gap-0 outline-none",
        // from below it is a page of its own, with the edge of the one under it in sight
        "data-[side=bottom]:top-4 data-[side=bottom]:h-auto data-[side=bottom]:rounded-t-(--radius-sheet) data-[side=bottom]:will-change-transform motion-reduce:data-[side=bottom]:animate-none",
        // inside a part of the page it fills that part, which the caller sets apart from the window's edge
        rest.container && "absolute md:data-[side=bottom]:rounded-(--radius-sheet)",
        className,
      )}
      {...rest}
    />
  )
}

export function DrawerHeader({
  className,
  children,
}: {
  className?: string
  children?: ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-4 p-4 pb-0 ps-5">
      <div className={cn("flex min-w-0 flex-col gap-1 pt-1", className)}>{children}</div>
      <SheetClose asChild>
        <IconButton type="button" aria-label={m.close()}>
          <X />
        </IconButton>
      </SheetClose>
    </div>
  )
}

export function DrawerBody({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("min-h-0 flex-1 overflow-y-auto px-5 py-4", className)} {...rest} />
}

export const DrawerFooter = SheetFooter
