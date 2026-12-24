import { CircleCheck, CircleExclamationPoint, CircleX, Info, X } from "lucide-react"
import { type ComponentProps, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { AlertAction, AlertDescription, Alert as BaseAlert } from "../../ui/alert"
import { IconButton } from "../icon-button"

type Props = ComponentProps<"div"> & {
  variant?: "error" | "success" | "warning" | "info"
  dismissible?: boolean
}

// Errors interrupt assistive tech; success and info are polite live updates; warnings stay static.
const looks = {
  info: { variant: "info", icon: Info, role: "status" },
  error: { variant: "destructive", icon: CircleX, role: "alert" },
  success: { variant: "success", icon: CircleCheck, role: "status" },
  warning: { variant: "caution", icon: CircleExclamationPoint, role: undefined },
} as const

export function Alert({ variant = "info", dismissible = false, children, ...rest }: Props) {
  const [dismissed, setDismissed] = useState(false)
  if (dismissed) return null
  const { icon: Icon, ...look } = looks[variant]
  return (
    <BaseAlert {...look} {...rest}>
      <Icon aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
      {dismissible ? (
        <AlertAction>
          <IconButton
            size="2xsmall"
            variant="transparent"
            type="button"
            aria-label={m.dismiss()}
            onClick={() => setDismissed(true)}
          >
            <X aria-hidden="true" />
          </IconButton>
        </AlertAction>
      ) : null}
    </BaseAlert>
  )
}
