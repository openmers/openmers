import { needsSamples } from "@openmers/contract/offers"
import { Button, Container, cn, Text } from "@openmers/ui"
import { Eye, Info, MousePointerClick, Sparkles } from "@openmers/ui/icons"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { listenStoreBridge, type StoreMessage, sendStoreBridge } from "../../lib/hostBridge"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { askSideChat } from "../builder/sideChatState"
import { DeviceSwitch } from "./DeviceSwitch"
import { OFFER_LOOKS } from "./kinds"
import { usePreview } from "./previewUrl"
import { ShopFrame } from "./ShopFrame"
import type { OfferDraft } from "./useOfferDraft"

const PICK_TYPES = ["openmers:pick"] as const
const WIDTH = { desktop: 840, mobile: null }

/**
 * The shop with the sales tool in it, live or not, with what is typed beside it. A part picked here
 * goes to the assistant, which makes the change.
 */
export function OfferPreview({
  draft,
  step,
  head,
}: {
  draft: OfferDraft
  step?: string
  /** Stands in place of the title. */
  head?: ReactNode
}) {
  const { asks, narrow } = OFFER_LOOKS[draft.offer.kind]
  const frame = useRef<HTMLIFrameElement>(null)
  const [picking, setPicking] = useState(false)
  const [device, setDevice] = useState<keyof typeof WIDTH>(narrow ? "mobile" : "desktop")
  const previewAt = usePreview(draft)
  const preview = previewAt(step)
  const [firstStep] = useState(step)
  // another step of what comes after an order is told to the page, too
  const { url } = draft.offer.kind === "after" ? previewAt(firstStep) : preview
  const { origin } = new URL(url)
  const canAsk = usePermissions().can("agent:use")
  const tell = (message: StoreMessage) =>
    sendStoreBridge(frame.current?.contentWindow, origin, message)

  useEffect(
    () =>
      listenStoreBridge(
        window,
        () => frame.current?.contentWindow,
        origin,
        PICK_TYPES,
        (message) => {
          if (message.type !== "openmers:pick") return
          setPicking(false)
          const { selector, text, path } = message
          askSideChat({ element: { selector, text, path } })
        },
      ),
    [origin],
  )

  function pick() {
    tell({ type: picking ? "openmers:pick:stop" : "openmers:pick:start" })
    setPicking(!picking)
  }

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="me-auto min-w-0">
          {head ?? (
            <Text size="small" weight="plus" className="flex items-center gap-2">
              <Eye aria-hidden className="size-4" />
              {m.preview()}
            </Text>
          )}
        </div>
        <DeviceSwitch value={device} onChange={setDevice} />
        {canAsk ? (
          <Button
            type="button"
            size="small"
            variant={picking ? "secondary" : "primary"}
            aria-pressed={picking}
            onClick={pick}
          >
            <MousePointerClick aria-hidden />
            {m.offers_pick()}
          </Button>
        ) : null}
      </div>
      <div
        className={cn(
          "overflow-hidden rounded-lg border",
          device === "desktop" ? "aspect-4/3" : "h-144",
        )}
      >
        <ShopFrame
          preview={{ ...preview, url }}
          width={WIDTH[device]}
          frame={frame}
          onLoad={() => picking && tell({ type: "openmers:pick:start" })}
        />
      </div>
      {needsSamples(draft.offer.kind, draft.shown.config) ? (
        <Text size="small" className="text-muted-foreground">
          {m.offers_sample_products()}
        </Text>
      ) : null}
      {canAsk ? (
        <>
          <Text
            size="small"
            className="flex items-start gap-2 text-muted-foreground"
            aria-live="polite"
          >
            <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
            {picking ? m.offers_picking() : m.offers_guide()}
          </Text>
          <div className="flex flex-wrap gap-2">
            {asks.map((text) => (
              <Button
                key={text}
                type="button"
                size="small"
                variant="secondary"
                onClick={() => askSideChat({ text })}
              >
                <Sparkles aria-hidden />
                {text}
              </Button>
            ))}
          </div>
        </>
      ) : null}
    </Container>
  )
}
