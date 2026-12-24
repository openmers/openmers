import { CircleCheck, Copy as CopyIcon } from "lucide-react"
import { type ComponentProps, type MouseEvent, useEffect, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"

type Props = ComponentProps<"button"> & {
  content: string
  variant?: "mini" | "default" | null
}

export function Copy({ children, className, content, variant = "default", ...rest }: Props) {
  const [done, setDone] = useState(false)
  const text = done ? m.copied() : m.copy()
  const iconClass = cn("text-muted-foreground", variant === "default" ? "size-4" : "size-3.5")

  useEffect(() => {
    if (!done) {
      return
    }
    const reset = setTimeout(() => setDone(false), 2000)
    return () => clearTimeout(reset)
  }, [done])

  function copyToClipboard(event: MouseEvent) {
    event.stopPropagation()
    setDone(true)
    navigator.clipboard?.writeText(content).catch(() => {})
  }

  return (
    <button
      aria-label={m.copy_code_snippet()}
      title={text}
      type="button"
      className={cn(
        "h-fit w-fit rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid",
        className,
      )}
      onClick={copyToClipboard}
      {...rest}
    >
      {children ??
        (done ? <CircleCheck className={iconClass} /> : <CopyIcon className={iconClass} />)}
    </button>
  )
}
