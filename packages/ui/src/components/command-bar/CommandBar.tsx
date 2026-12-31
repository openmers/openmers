import { Popover as PopoverPrimitive } from "radix-ui"
import { type ComponentProps, type ReactNode, useEffect, useEffectEvent } from "react"
import { Kbd } from "../../ui/kbd"
import { cn } from "../../utils/cn"

type Props = {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  children?: ReactNode
}

export function CommandBar({ open, defaultOpen = false, onOpenChange, children }: Props) {
  return (
    <PopoverPrimitive.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      {/* An invisible fixed anchor keeps the bar at the bottom center of the viewport. */}
      <PopoverPrimitive.Anchor
        aria-hidden="true"
        className="fixed bottom-20 left-1/2 h-px w-px -translate-x-1/2"
      />
      <PopoverPrimitive.Content
        data-slot="popover-content"
        side="top"
        sideOffset={0}
        // The bar appears next to the page selection; it must not steal focus from it.
        onOpenAutoFocus={(event) => event.preventDefault()}
        className={
          "duration-200 ease-(--ease-swift) data-open:animate-in data-open:fade-in-0 data-open:slide-in-from-bottom-2 data-closed:animate-out data-closed:fade-out-0"
        }
      >
        {children}
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Root>
  )
}

export function CommandBarBar({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex h-9 items-center gap-1 rounded-full bg-chrome p-1 text-sm text-chrome-foreground shadow-(--elevation-save-bar)",
        className,
      )}
      {...rest}
    />
  )
}

export function CommandBarValue({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cn("pe-2 ps-3 whitespace-nowrap text-chrome-muted tabular-nums", className)}
      {...rest}
    />
  )
}

export function CommandBarSeparator({
  className,
  ...rest
}: Omit<ComponentProps<"div">, "children">) {
  return <div className={cn("hidden", className)} {...rest} />
}

type CommandProps = Omit<ComponentProps<"button">, "onClick" | "children"> & {
  action: () => void | Promise<void>
  label: string
  shortcut: string
}

function isInputElement(element: Element | null) {
  if (!element) return false
  const tag = element.tagName
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    element.hasAttribute("contenteditable")
  )
}

export function CommandBarCommand({
  className,
  type = "button",
  label,
  action,
  shortcut,
  disabled,
  ...rest
}: CommandProps) {
  const run = useEffectEvent(action)
  useEffect(() => {
    if (disabled) return
    function handleKeyDown(event: KeyboardEvent) {
      if (isInputElement(document.activeElement)) return
      if (event.key.toLowerCase() === shortcut.toLowerCase()) {
        event.preventDefault()
        event.stopPropagation()
        run()
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [shortcut, disabled])

  return (
    <button
      className={cn(
        "flex h-7 items-center gap-2 rounded-full bg-chrome-control pe-1 ps-3 font-medium whitespace-nowrap outline-none transition-[background-color,scale] hover:bg-chrome-control-hover focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid active:scale-97 disabled:opacity-50",
        className,
      )}
      type={type}
      onClick={action}
      disabled={disabled}
      {...rest}
    >
      <span>{label}</span>
      <Kbd className="rounded-full bg-chrome text-chrome-muted">{shortcut.toUpperCase()}</Kbd>
    </button>
  )
}
