import { Button, cn } from "@openmers/ui"
import { useEffect, useRef, useState } from "react"
import {
  listenStoreBridge,
  type StoreElement,
  type StoreMessage,
  sendStoreBridge,
} from "../../lib/hostBridge"
import { FrameToolbar } from "./FrameToolbar"

/** Storefront preview origin; the dev storefront's default port when unset. */
export const STOREFRONT_URL = import.meta.env.VITE_STOREFRONT_URL || "http://localhost:4321"

const STOREFRONT_ORIGIN = new URL(STOREFRONT_URL).origin
const PICK_TYPES = ["openmers:pick"] as const

type Device = "desktop" | "mobile"

/** URL of `path` in the preview iframe, carrying the flag that loads the picker script. */
function previewUrl(path: string): string {
  const url = new URL(path, STOREFRONT_URL)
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
  const url = new URL(load.path, STOREFRONT_URL).href

  useEffect(
    () =>
      listenStoreBridge(
        window,
        () => frame.current?.contentWindow,
        STOREFRONT_ORIGIN,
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
    [onElement],
  )

  function tellFrame(message: StoreMessage) {
    sendStoreBridge(frame.current?.contentWindow, STOREFRONT_ORIGIN, message)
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
        label="Store address"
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
            onClick={() => setDevice(item)}
          >
            {item === "desktop" ? "Desktop" : "Mobile"}
          </Button>
        ))}
        <Button
          type="button"
          size="small"
          variant={pickMode ? "secondary" : "transparent"}
          aria-pressed={pickMode}
          onClick={togglePick}
        >
          Select element
        </Button>
      </FrameToolbar>
      <div className="flex min-h-0 flex-1 justify-center bg-muted">
        <iframe
          key={load.key}
          ref={frame}
          title="Store preview"
          src={previewUrl(load.path)}
          onLoad={() => {
            if (pickMode) tellFrame({ type: "openmers:pick:start" })
          }}
          className={cn("h-full border-0 bg-background", device === "mobile" ? "w-97.5" : "w-full")}
        />
      </div>
    </div>
  )
}
