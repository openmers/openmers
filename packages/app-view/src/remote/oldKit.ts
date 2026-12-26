import { createElement, type ReactNode } from "react"

// Apps from before the shop had a kit of its own took their parts from the admin's. Until their next version those
// parts are drawn with the ones of the theme.

type Props = Record<string, unknown> & { children?: ReactNode; className?: string }

const BUTTONS: Record<string, string> = {
  primary: "default",
  secondary: "outline",
  transparent: "ghost",
  danger: "destructive",
}
const join = (...names: (string | undefined)[]) => names.filter(Boolean).join(" ")

const button = ({ variant = "primary", size: _, isLoading, disabled, ...rest }: Props) =>
  createElement("ui:Button", {
    ...rest,
    variant: BUTTONS[String(variant)] ?? "default",
    disabled: disabled === true || isLoading === true,
  })

const text =
  (tag: string, look: string) =>
  ({ size: _, weight: __, leading: ___, level, className, ...rest }: Props) =>
    createElement(typeof level === "string" && /^h[1-6]$/.test(level) ? level : tag, {
      ...rest,
      className: join(look, className),
    })

const badge = ({ color, size: _, ...rest }: Props) =>
  createElement("ui:Badge", { ...rest, variant: color === "red" ? "destructive" : "secondary" })

const nothing = () => undefined

export const oldKit: Record<string, unknown> = {
  Button: button,
  IconButton: button,
  Badge: badge,
  StatusBadge: badge,
  Alert: ({ variant, dismissible: _, ...rest }: Props) =>
    createElement("ui:Alert", {
      ...rest,
      variant: variant === "error" ? "destructive" : "default",
    }),
  Heading: text("h2", "text-lg font-semibold"),
  Text: text("p", "text-sm"),
  Hint: text("p", "text-sm text-muted-foreground"),
  Container: text("div", "rounded-lg border p-4"),
  Divider: () => createElement("ui:Separator"),
  toast: Object.assign(nothing, { success: nothing, error: nothing, info: nothing }),
}
