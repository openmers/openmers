import { X } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"
import { m } from "../../paraglide/messages.js"
import { DialogClose, DialogContent, DialogDescription, DialogTitle } from "../../ui/dialog"
import { cn } from "../../utils/cn"
import { IconButton } from "../icon-button"

export {
  Dialog as FocusModal,
  DialogClose as FocusModalClose,
  DialogTrigger as FocusModalTrigger,
} from "../../ui/dialog"

export const FocusModalTitle = DialogTitle
export const FocusModalDescription = DialogDescription

export function FocusModalContent({ className, ...rest }: ComponentProps<typeof DialogContent>) {
  return (
    <DialogContent
      showCloseButton={false}
      className={cn("flex max-w-xl flex-col gap-0 p-0", className)}
      {...rest}
    />
  )
}

/** The title and anything beside it, with the close button at the end. */
export function FocusModalHeader({
  className,
  children,
}: {
  className?: string
  children?: ReactNode
}) {
  return (
    <div className={cn("flex items-start gap-2 p-4 pb-0 ps-5", className)}>
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 pt-1">
        {children}
      </div>
      <DialogClose asChild>
        <IconButton type="button" aria-label={m.close()}>
          <X />
        </IconButton>
      </DialogClose>
    </div>
  )
}

export function FocusModalBody({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("flex-1 px-5 py-4", className)} {...rest} />
}

export function FocusModalFooter({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex items-center justify-end gap-2 px-5 pt-0 pb-5", className)}
      {...rest}
    />
  )
}
