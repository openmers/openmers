import { AlertDialog as AlertDialogPrimitive } from "radix-ui"
import type { ComponentProps } from "react"
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../ui/alert-dialog"
import { Button } from "../button"
import { type PromptVariant, PromptVariantContext, usePromptVariant } from "./context"

export {
  AlertDialogContent as PromptContent,
  AlertDialogTrigger as PromptTrigger,
} from "../../ui/alert-dialog"

type RootProps = ComponentProps<typeof AlertDialog> & { variant?: PromptVariant }

export function Prompt({ variant = "danger", ...rest }: RootProps) {
  return (
    <PromptVariantContext value={variant}>
      <AlertDialog {...rest} />
    </PromptVariantContext>
  )
}

export const PromptTitle = AlertDialogTitle
export const PromptDescription = AlertDialogDescription
export const PromptHeader = AlertDialogHeader
export const PromptFooter = AlertDialogFooter

export function PromptAction(props: ComponentProps<typeof Button>) {
  const variant = usePromptVariant()
  return (
    <AlertDialogPrimitive.Action asChild>
      <Button variant={variant === "danger" ? "danger" : "primary"} {...props} />
    </AlertDialogPrimitive.Action>
  )
}

export function PromptCancel(props: ComponentProps<typeof Button>) {
  return (
    <AlertDialogPrimitive.Cancel asChild>
      <Button variant="secondary" {...props} />
    </AlertDialogPrimitive.Cancel>
  )
}
