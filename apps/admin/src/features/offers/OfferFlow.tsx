import { Badge, Button, Container, cn, Text } from "@openmers/ui"
import { ChevronRight, Settings, Sparkles } from "@openmers/ui/icons"
import { Fragment } from "react"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { askSideChat } from "../builder/sideChatState"
import type { FlowStep } from "./flows"

/**
 * The steps of a sales tool from left to right. The chosen one shows in the preview below, and can be
 * given to the assistant or set by hand.
 */
export function OfferFlow({
  steps,
  chosen,
  onChoose,
  onSettings,
}: {
  steps: FlowStep[]
  chosen: string
  onChoose: (step: FlowStep) => void
  onSettings: (group: string) => void
}) {
  const canAsk = usePermissions().can("agent:use")
  const step = steps.find(({ id }) => id === chosen)
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Text size="small" weight="plus">
          {m.offers_flow()}
        </Text>
        <Text size="small" className="text-muted-foreground">
          {m.offers_flow_hint()}
        </Text>
      </div>
      <ol aria-label={m.offers_flow()} className="flex items-stretch gap-1 overflow-x-auto pb-2">
        {steps.map((item, index) => (
          <Fragment key={item.id}>
            {index > 0 ? (
              <li className="flex shrink-0 flex-col items-center justify-center text-muted-foreground text-xs">
                {item.after}
                <ChevronRight aria-hidden className="size-4 rtl:rotate-180" />
              </li>
            ) : null}
            <li className="flex min-w-36 flex-1">
              <button
                type="button"
                aria-pressed={item.id === chosen}
                onClick={() => onChoose(item)}
                className={cn(
                  "squircle flex w-full cursor-pointer flex-col gap-1.5 rounded-(--radius-item) border p-3 text-start text-sm outline-ring hover:bg-muted focus-visible:outline-2",
                  item.on ? "bg-card" : "border-dashed text-muted-foreground",
                  item.id === chosen && "border-primary",
                )}
              >
                <span className="flex items-center gap-2 font-medium">
                  <item.icon aria-hidden className="size-4 shrink-0" />
                  {item.title}
                </span>
                <span className="line-clamp-2 text-muted-foreground text-xs">{item.text}</span>
                {item.count ? <Badge className="mt-auto self-start">{item.count}</Badge> : null}
              </button>
            </li>
          </Fragment>
        ))}
      </ol>
      {step ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={() => onSettings(step.group)}
          >
            <Settings aria-hidden />
            {m.offers_flow_settings()}
          </Button>
          {canAsk ? (
            <Button
              type="button"
              size="small"
              variant="secondary"
              onClick={() => askSideChat({ text: m.offers_flow_ask({ step: step.title }) })}
            >
              <Sparkles aria-hidden />
              {m.offers_ask()}
            </Button>
          ) : null}
        </div>
      ) : null}
    </Container>
  )
}
