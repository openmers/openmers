import { Button, Container, cn, Text } from "@openmers/ui"
import { MousePointerClick, Sparkles } from "@openmers/ui/icons"
import { useEffect, useRef, useState } from "react"
import { listenStoreBridge, type StoreMessage, sendStoreBridge } from "../../lib/hostBridge"
import { usePermissions } from "../../lib/permissions"
import { useShopUrl } from "../../lib/useShopUrl"
import { m } from "../../paraglide/messages.js"
import { askSideChat } from "../builder/sideChatState"
import { OFFER_LOOKS, type Offer } from "./kinds"

const PICK_TYPES = ["openmers:pick"] as const

/**
 * The shop with the saved state of a sales tool in it, live or not. A part picked here goes to the
 * assistant beside the page, which makes the change; the frame loads again when the record changed.
 */
export function OfferPreview({ offer, step }: { offer: Offer; step?: string }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [picking, setPicking] = useState(false)
  const [mobile, setMobile] = useState(false)
  const shop = useShopUrl()
  const { origin } = new URL(shop)
  const canAsk = usePermissions().can("agent:use")
  const { previewPath, asks, low } = OFFER_LOOKS[offer.kind]
  const url = new URL(previewPath?.(offer.publicId) ?? "/", shop)
  url.searchParams.set("om_pick", "1")
  url.searchParams.set("om_offer", offer.publicId)
  if (step) url.searchParams.set("om_step", step)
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
        <Text size="small" weight="plus" className="me-auto">
          {m.offers_preview()}
        </Text>
        {[false, true].map((item) => (
          <Button
            key={String(item)}
            type="button"
            size="small"
            variant={mobile === item ? "secondary" : "transparent"}
            aria-pressed={mobile === item}
            className="max-md:hidden"
            onClick={() => setMobile(item)}
          >
            {item ? m.mobile() : m.desktop()}
          </Button>
        ))}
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
          "flex justify-center overflow-hidden rounded-lg border bg-muted",
          low ? "h-96" : "h-160",
        )}
      >
        <iframe
          key={offer.updatedAt}
          ref={frame}
          title={m.store_preview()}
          src={url.href}
          onLoad={() => {
            if (picking) tell({ type: "openmers:pick:start" })
          }}
          className={cn("h-full border-0 bg-background", mobile ? "w-97.5" : "w-full")}
        />
      </div>
      {canAsk ? (
        <>
          <Text size="small" className="text-muted-foreground" aria-live="polite">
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
