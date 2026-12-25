import { Check, ChevronDown } from "lucide-react"
import { Collapsible } from "radix-ui"
import { type ReactNode, useId, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"
import { IconButton } from "../icon-button"
import { ProgressRing } from "../progress-ring"

export type SetupStep = {
  id: string
  title: string
  description?: ReactNode
  /** Usually one button. */
  action?: ReactNode
  done: boolean
}

const slide =
  "overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down"

/** A short list of first tasks, one open at a time. Done comes from the owner; nobody ticks a step. */
export function SetupGuide({
  title,
  description,
  steps,
  className,
}: {
  title: string
  description?: ReactNode
  steps: SetupStep[]
  className?: string
}) {
  const id = useId()
  const [expanded, setExpanded] = useState(true)
  const [current, setCurrent] = useState(() => steps.find((step) => !step.done)?.id)
  const done = steps.filter((step) => step.done).length
  return (
    <Collapsible.Root open={expanded} onOpenChange={setExpanded} asChild>
      <section
        aria-labelledby={id}
        className={cn(
          "squircle w-full rounded-(--radius-card) bg-card text-sm text-card-foreground shadow-(--elevation-card)",
          className,
        )}
      >
        <header className="flex items-start gap-3 p-4">
          <div className="min-w-0 flex-1">
            <h2 id={id} className="text-base/5.5 font-medium">
              {title}
            </h2>
            {description ? <p className="mt-0.5 text-muted-foreground">{description}</p> : null}
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-subtle">
              <ProgressRing value={done} max={steps.length} aria-label={title} />
              {m.steps_done({ done, total: steps.length })}
            </p>
          </div>
          <Collapsible.Trigger asChild>
            <IconButton
              variant="transparent"
              aria-label={expanded ? m.collapse() : m.expand()}
              className="aria-expanded:not-hover:bg-transparent"
            >
              <ChevronDown
                aria-hidden
                className={cn(
                  "transition-transform duration-250 ease-(--ease-swift)",
                  expanded && "rotate-180",
                )}
              />
            </IconButton>
          </Collapsible.Trigger>
        </header>
        <Collapsible.Content className={slide}>
          <ol className="flex flex-col gap-0.5 px-2 pb-2">
            {steps.map((step) => (
              <Step
                key={step.id}
                step={step}
                open={current === step.id}
                onOpen={(open) => setCurrent(open ? step.id : undefined)}
              />
            ))}
          </ol>
        </Collapsible.Content>
      </section>
    </Collapsible.Root>
  )
}

function Step({
  step,
  open,
  onOpen,
}: {
  step: SetupStep
  open: boolean
  onOpen: (open: boolean) => void
}) {
  return (
    <li
      className={cn(
        "squircle flex gap-2 rounded-(--radius-control) p-2 transition-colors duration-150",
        open ? "bg-muted" : "hover:bg-muted",
      )}
    >
      <span
        className={cn(
          "mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-full",
          step.done
            ? "bg-primary text-primary-foreground"
            : "border-[1.5px] border-muted-foreground border-dashed",
        )}
      >
        {step.done ? <Check aria-label={m.done()} className="size-3 stroke-3" /> : null}
      </span>
      <Collapsible.Root open={open} onOpenChange={onOpen} className="flex min-w-0 flex-1 flex-col">
        <Collapsible.Trigger
          className={cn(
            "rounded-sm py-0.5 text-start outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid",
            open && "font-medium",
            step.done && !open && "text-muted-foreground",
          )}
        >
          {step.title}
        </Collapsible.Trigger>
        <Collapsible.Content className={slide}>
          <div className="pt-0.5 pb-1">
            <div className="max-w-prose text-muted-foreground">{step.description}</div>
            {step.action ? <div className="mt-3 flex gap-2">{step.action}</div> : null}
          </div>
        </Collapsible.Content>
      </Collapsible.Root>
    </li>
  )
}
