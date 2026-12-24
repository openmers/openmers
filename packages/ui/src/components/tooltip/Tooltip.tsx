import type { CSSProperties, MouseEventHandler, ReactNode } from "react"
import { Tooltip as Root, TooltipContent, TooltipProvider, TooltipTrigger } from "../../ui/tooltip"
import { cn } from "../../utils/cn"

type Props = {
  /** Tooltip body. */
  content: ReactNode
  children?: ReactNode
  /** Renders `children` as the trigger element instead of wrapping it in a button. */
  asChild?: boolean
  className?: string
  side?: "bottom" | "left" | "top" | "right"
  sideOffset?: number
  maxWidth?: number
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  delayDuration?: number
  skipDelayDuration?: number
  disabled?: boolean
  onClick?: MouseEventHandler<HTMLButtonElement>
}

export function Tooltip({
  content,
  children,
  asChild,
  className,
  side,
  sideOffset = 6,
  maxWidth = 220,
  open,
  defaultOpen,
  onOpenChange,
  delayDuration = 100,
  skipDelayDuration = 300,
  disabled,
  onClick,
}: Props) {
  return (
    <TooltipProvider delayDuration={delayDuration} skipDelayDuration={skipDelayDuration}>
      <Root
        open={disabled ? false : open}
        defaultOpen={defaultOpen}
        onOpenChange={onOpenChange}
        delayDuration={delayDuration}
      >
        <TooltipTrigger asChild={asChild} onClick={onClick}>
          {children}
        </TooltipTrigger>
        <TooltipContent
          side={side}
          sideOffset={sideOffset}
          className={cn("max-w-(--tooltip-max-width)", className)}
          style={{ "--tooltip-max-width": `${maxWidth}px` } as CSSProperties}
        >
          {content}
        </TooltipContent>
      </Root>
    </TooltipProvider>
  )
}
