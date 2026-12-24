import { Button, cn } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import {
  listenStoreBridge,
  type StoreElement,
  type StoreMessage,
  sendStoreBridge,
} from "../../lib/hostBridge"
import { meQuery } from "../../lib/session"
import { m } from "../../paraglide/messages.js"
import { FrameToolbar } from "./FrameToolbar"

/** Development only: the storefront's own dev server. A real shop's address comes from the API. */
const DEV_STOREFRONT = import.meta.env.DEV
  ? import.meta.env.VITE_STOREFRONT_URL || "http://localhost:4321"
  : undefined

const PICK_TYPES = ["openmers:pick"] as const

type Device = "desktop" | "mobile"

/** URL of `path` in the preview iframe, carrying the flag that loads the picker script. */
function previewUrl(path: string, shop: string): string {
  const url = new URL(path, shop)
  url.searchParams.set("om_pick", "1")
  return url.href
}

/**
 * Storefront preview. The storefront is another origin, so the route bar drives the frame and cannot
 * follow in-frame clicks. Element selection uses postMessage to that iframe.
 */
export function StoreTab({ onElement }: { onElement?: (element: StoreElement) => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [load, setLoad] = useState({ path: "/", key: 0 })
  const [device, setDevice] = useState<Device>("desktop")
  const [pickMode, setPickMode] = useState(false)
  const { data: me } = useQuery(meQuery())
  const shop = DEV_STOREFRONT ?? me?.storefrontUrl ?? window.location.origin
  const origin = new URL(shop).origin
  const url = new URL(load.path, shop).href

  useEffect(
    () =>
      listenStoreBridge(
        window,
        () => frame.current?.contentWindow,
        origin,
        PICK_TYPES,
        (message) => {
          if (message.type !== "openmers:pick") return
          setPickMode(false)
          onElement?.({
            selector: message.selector,
            text: message.text,
            path: message.path,
          })
        },
      ),
    [onElement, origin],
  )

  function tellFrame(message: StoreMessage) {
    sendStoreBridge(frame.current?.contentWindow, origin, message)
  }

  function togglePick() {
    if (pickMode) {
      setPickMode(false)
      tellFrame({ type: "openmers:pick:stop" })
      return
    }
    setPickMode(true)
    tellFrame({ type: "openmers:pick:start" })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FrameToolbar
        label={m.store_address()}
        path={load.path}
        onGo={(path) => setLoad((previous) => ({ path, key: previous.key + 1 }))}
        onReload={() => setLoad((previous) => ({ ...previous, key: previous.key + 1 }))}
        openHref={url}
      >
        {(["desktop", "mobile"] as const).map((item) => (
          <Button
            key={item}
            type="button"
            size="small"
            variant={device === item ? "secondary" : "transparent"}
            aria-pressed={device === item}
            className="max-md:hidden"
            onClick={() => setDevice(item)}
          >
            {item === "desktop" ? m.desktop() : m.mobile()}
          </Button>
        ))}
        <Button
          type="button"
          size="small"
          variant={pickMode ? "secondary" : "transparent"}
          aria-pressed={pickMode}
          onClick={togglePick}
        >
          {m.select_element()}
        </Button>
      </FrameToolbar>
      <div className="flex min-h-0 flex-1 justify-center bg-muted">
        <iframe
          key={load.key}
          ref={frame}
          title={m.store_preview()}
          src={previewUrl(load.path, shop)}
          onLoad={() => {
            if (pickMode) tellFrame({ type: "openmers:pick:start" })
          }}
          className={cn("h-full border-0 bg-background", device === "mobile" ? "w-97.5" : "w-full")}
        />
      </div>
    </div>
  )
}
