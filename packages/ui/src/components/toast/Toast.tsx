import { CircleAlert, CircleCheck, CircleX, Info, LoaderCircle, X } from "lucide-react"
import type { ReactNode } from "react"
import { toast as sonnerToast } from "sonner"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"
import type { ToastActionProps, ToastVariant } from "./types"

type Props = {
  id: string | number
  variant?: ToastVariant
  title: string
  description?: string
  action?: ToastActionProps
  icon?: ReactNode
  dismissable?: boolean
}

// Toasts are dark in both themes, so the marks keep one colour.
const icons: Record<ToastVariant, ReactNode> = {
  success: <CircleCheck className="text-[#8ae156]" />,
  warning: <CircleAlert className="text-[#ffd607]" />,
  error: <CircleX />,
  loading: <LoaderCircle className="animate-spin" />,
  info: <Info className="text-[#5bc9eb]" />,
}

export function Toast({
  id,
  variant = "info",
  title,
  description,
  action,
  icon,
  dismissable = true,
}: Props) {
  return (
    <div
      role="status"
      data-variant={variant}
      className={cn(
        "squircle flex w-fit max-w-[min(26rem,calc(100vw-2rem))] items-center gap-2 rounded-(--radius-control) py-2 pe-2 ps-3 text-sm shadow-(--elevation-toast)",
        variant === "error" ? "bg-destructive text-white" : "bg-chrome text-chrome-foreground",
      )}
    >
      <span className="shrink-0" aria-hidden="true">
        {icon ?? icons[variant]}
      </span>
      <div className="flex min-w-0 flex-1 flex-col pe-1">
        <span className="font-medium">{title}</span>
        {description && <span className="text-xs opacity-70">{description}</span>}
      </div>
      {action && (
        <button
          type="button"
          className={cn(
            "shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors",
            action.variant === "destructive"
              ? "bg-destructive text-white hover:bg-destructive-hover"
              : "bg-chrome-control text-chrome-foreground hover:bg-chrome-control-hover",
          )}
          onClick={action.onClick}
        >
          {action.label}
        </button>
      )}
      {dismissable && (
        <button
          type="button"
          aria-label={m.dismiss_notification()}
          className="shrink-0 rounded-full p-1 opacity-70 transition-opacity hover:opacity-100"
          onClick={() => sonnerToast.dismiss(id)}
        >
          <X aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
