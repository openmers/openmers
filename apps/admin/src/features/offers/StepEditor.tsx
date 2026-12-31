import { Button, cn } from "@openmers/ui"
import { ArrowLeft, Palette, Sparkles, Tag, Ticket, Trash2 } from "@openmers/ui/icons"
import { type ReactNode, useState } from "react"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { askSideChat } from "../builder/sideChatState"
import { AfterStepCards } from "./AfterStepCards"
import type { OfferTab } from "./fields/types"
import type { Flow } from "./flow/types"
import { OfferCards } from "./OfferCards"
import { OfferPreview } from "./OfferPreview"
import { OfferTabs, type TabItem } from "./OfferTabs"
import { TwoColumns } from "./TwoColumns"
import type { OfferDraft } from "./useOfferDraft"

const CONTENT: TabItem<OfferTab> = { id: "content", label: m.offers_tab_content(), icon: Tag }
const DISCOUNT: TabItem<OfferTab> = {
  id: "discount",
  label: m.offers_reward_code(),
  icon: Ticket,
}
const STYLE: TabItem<OfferTab> = { id: "style", label: m.offers_look(), icon: Palette }

/** One step of the way opened: its settings, and the shop at that step. */
export function StepEditor({
  draft,
  flow,
  step,
  part = "content",
  onStep,
  onBack,
}: {
  draft: OfferDraft
  flow: Flow
  step: string
  part?: OfferTab
  onStep: (step: string) => void
  onBack: () => void
}) {
  const canAsk = usePermissions().can("agent:use")
  const [tab, setTab] = useState<OfferTab>(part)
  const { kind } = draft.offer
  const steps = flow.nodes.filter(({ number }) => number)
  const title = steps.find(({ id }) => id === step)?.title ?? ""
  const discount = kind === "popup" && steps.some(({ id }) => id === "success")
  const tabs = [CONTENT, ...(discount ? [DISCOUNT] : []), STYLE]
  const strip: ReactNode = (
    <ol aria-label={m.offers_flow()} className="flex flex-wrap items-center gap-1">
      {steps.map(({ id, number, title }) => (
        <li key={id}>
          <button
            type="button"
            aria-current={id === step ? "step" : undefined}
            onClick={() => onStep(id)}
            className={cn(
              "flex h-7 cursor-pointer items-center gap-1.5 rounded-(--radius-inner) px-1.5 text-sm outline-ring hover:bg-muted focus-visible:outline-2",
              id === step ? "font-medium" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "grid size-5 place-items-center rounded-full text-xs",
                id === step ? "bg-primary text-primary-foreground" : "bg-muted",
              )}
            >
              {number}
            </span>
            {title}
          </button>
        </li>
      ))}
    </ol>
  )
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="small" variant="secondary" onClick={onBack}>
          <ArrowLeft aria-hidden />
          {m.offers_flow_back()}
        </Button>
        {canAsk ? (
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={() => askSideChat({ text: m.offers_flow_ask({ step: title }) })}
          >
            <Sparkles aria-hidden />
            {m.offers_ask()}
          </Button>
        ) : null}
        {kind === "after" && steps.length > 1 && draft.canWrite ? (
          <Button
            type="button"
            size="small"
            variant="transparent"
            className="ms-auto"
            onClick={() => {
              const all = draft.shown.config.steps as unknown[]
              draft.setConfig("steps", all.toSpliced(Number(step), 1))
              onBack()
            }}
          >
            <Trash2 aria-hidden className="text-destructive" />
            {m.offers_flow_remove()}
          </Button>
        ) : null}
      </div>
      <TwoColumns wide aside={<OfferPreview draft={draft} step={step} head={strip} />}>
        <OfferTabs label={title} tabs={tabs} value={tab} onChange={setTab} />
        <fieldset disabled={draft.locked} className="flex min-w-0 flex-col gap-4">
          {kind === "after" && tab === "content" ? (
            <AfterStepCards draft={draft} index={Number(step)} />
          ) : (
            <OfferCards draft={draft} tab={tab} step={step} />
          )}
        </fieldset>
      </TwoColumns>
    </div>
  )
}
