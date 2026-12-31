import { AFTER_STEPS, afterStep } from "@openmers/contract/offers"
import { Button, Container, cn, Text } from "@openmers/ui"
import {
  ChartColumn,
  Gift,
  type LucideIcon,
  MessageSquareText,
  Plus,
  Zap,
} from "@openmers/ui/icons"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import type { OfferTab } from "./fields/types"
import { afterFlow } from "./flow/afterFlow"
import { FlowCanvas } from "./flow/FlowCanvas"
import { popupFlow } from "./flow/popupFlow"
import type { FlowPlace } from "./flow/types"
import { OfferAnalytics } from "./OfferAnalytics"
import { AudienceCards, NameCard, OfferCards } from "./OfferCards"
import { OfferTabs, type TabItem } from "./OfferTabs"
import { usePreview } from "./previewUrl"
import { ShopFrame } from "./ShopFrame"
import { StepEditor } from "./StepEditor"
import type { OfferDraft } from "./useOfferDraft"

type Tab = "trigger" | "flow" | "analytics"

const FLOWS = {
  popup: { of: popupFlow, icon: MessageSquareText as LucideIcon, label: m.offers_window() },
  after: { of: afterFlow, icon: Gift as LucideIcon, label: m.offers_tab_offers() },
}
export type FlowKind = keyof typeof FLOWS
export const hasFlow = (kind: string): kind is FlowKind => Object.hasOwn(FLOWS, kind)

/** A sales tool with more than one step: when it starts, the way through it, and what came of it. */
export function FlowEditor({ draft, kind }: { draft: OfferDraft; kind: FlowKind }) {
  const { of, icon, label } = FLOWS[kind]
  const flow = of(draft.shown)
  const [tab, setTab] = useState<Tab>("flow")
  const [open, setOpen] = useState<{ step: string; part?: OfferTab } | null>(null)
  const tabs: TabItem<Tab>[] = [
    { id: "trigger", label: m.offers_tab_trigger(), icon: Zap },
    { id: "flow", label, icon },
    { id: "analytics", label: m.offers_tab_analytics(), icon: ChartColumn },
  ]
  function go(place: FlowPlace) {
    if ("tab" in place) setTab(place.tab)
    else setOpen(place)
  }
  return (
    <div className="flex flex-col gap-4">
      <OfferTabs
        label={m.offers_tab_settings()}
        tabs={tabs}
        value={tab}
        onChange={(next) => {
          setTab(next)
          setOpen(null)
        }}
      />
      {tab === "trigger" ? (
        <fieldset disabled={draft.locked} className="@container min-w-0">
          <div className="grid items-start gap-4 @3xl:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              <OfferCards draft={draft} tab="trigger" />
              <NameCard draft={draft} />
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <AudienceCards draft={draft} />
            </div>
          </div>
        </fieldset>
      ) : tab === "analytics" ? (
        <OfferAnalytics offer={draft.offer} />
      ) : open ? (
        <StepEditor
          key={open.part}
          draft={draft}
          flow={flow}
          step={open.step}
          part={open.part}
          onStep={(step) => setOpen({ ...open, step })}
          onBack={() => setOpen(null)}
        />
      ) : (
        <FlowOverview draft={draft} flow={flow} kind={kind} onOpen={go} />
      )}
    </div>
  )
}

function FlowOverview({
  draft,
  flow,
  kind,
  onOpen,
}: {
  draft: OfferDraft
  flow: ReturnType<typeof popupFlow>
  kind: FlowKind
  onOpen: (place: FlowPlace) => void
}) {
  const [all, setAll] = useState(false)
  const previewOf = usePreview(draft)
  const steps = (draft.shown.config.steps ?? []) as unknown[]
  const discount = flow.nodes.some(({ id }) => id === "success")
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="me-auto flex min-w-0 flex-col">
          <h2 className="font-medium text-sm">{flow.title}</h2>
          <Text size="small" className="text-muted-foreground">
            {m.offers_flow_desc()}
          </Text>
        </div>
        <div className="flex rounded-(--radius-control) bg-muted p-0.5">
          {[false, true].map((item) => (
            <button
              key={String(item)}
              type="button"
              aria-pressed={all === item}
              onClick={() => setAll(item)}
              className={cn(
                "h-7 cursor-pointer rounded-(--radius-inner) px-3 text-sm outline-ring focus-visible:outline-2",
                all === item
                  ? "bg-background font-medium shadow-(--elevation-knob)"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item ? m.offers_flow_all() : m.offers_flow()}
            </button>
          ))}
        </div>
        {kind === "popup" && discount ? (
          <Button
            type="button"
            size="small"
            onClick={() => onOpen({ step: "window", part: "discount" })}
          >
            <Gift aria-hidden />
            {m.offers_flow_edit()}
          </Button>
        ) : null}
        {kind === "after" && draft.canWrite && steps.length < AFTER_STEPS ? (
          <Button
            type="button"
            size="small"
            onClick={() => {
              const when = steps.length > 0 ? "declined" : "always"
              draft.setConfig("steps", [...steps, afterStep.parse({ when })])
              onOpen({ step: String(steps.length) })
            }}
          >
            <Plus aria-hidden />
            {m.offers_add_step()}
          </Button>
        ) : null}
      </div>
      {all ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {flow.nodes.map(({ id, number, title, text, opens }) =>
            number && opens ? (
              <li key={id} className="relative flex flex-col gap-2">
                <span className="font-medium">
                  {number}. {title}
                </span>
                <div className="h-72 overflow-hidden rounded-lg border">
                  {text ? null : <ShopFrame preview={previewOf(id)} width={840} still />}
                </div>
                <button
                  type="button"
                  aria-label={m.offers_flow_open({ step: title })}
                  onClick={() => onOpen(opens)}
                  className="absolute inset-0 cursor-pointer rounded-lg outline-ring focus-visible:outline-2"
                />
              </li>
            ) : null,
          )}
        </ul>
      ) : (
        <FlowCanvas
          flow={flow}
          previewOf={previewOf}
          locked={draft.locked}
          onOpen={onOpen}
          onToggle={draft.setConfig}
        />
      )}
    </Container>
  )
}
