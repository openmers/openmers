import { cn } from "@openmers/ui"
import { type RefObject, useLayoutEffect, useRef, useState } from "react"
import { m } from "../../paraglide/messages.js"

/**
 * The shop as wide as `width` says, made smaller until it fits its box. A new address loads behind the
 * old one and takes its place when it is there, so nothing blinks.
 */
export function ShopFrame({
  url,
  width,
  frame,
  onLoad,
  still = false,
}: {
  url: string
  /** Of the shop's window; `null` = as wide as there is room. */
  width: number | null
  frame?: RefObject<HTMLIFrameElement | null>
  onLoad?: () => void
  /** Only a picture: it cannot be used, and readers pass it over. */
  still?: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState({ width: 0, height: 0 })
  const [ready, setReady] = useState(url)
  useLayoutEffect(() => {
    if (!box.current) return
    const watch = new ResizeObserver(([entry]) => {
      if (entry) setRoom({ width: entry.contentRect.width, height: entry.contentRect.height })
    })
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [])
  const shown = width ?? room.width
  const scale = shown > 0 && room.width > 0 ? Math.min(1, room.width / shown) : 1
  const size = {
    width: shown || "100%",
    height: room.height ? room.height / scale : "100%",
    transform: scale === 1 ? undefined : `scale(${scale})`,
    marginInlineStart: Math.max(0, (room.width - shown * scale) / 2),
  }
  return (
    <div ref={box} inert={still} className="relative size-full overflow-hidden bg-muted">
      {(ready === url ? [url] : [ready, url]).map((address) => (
        <iframe
          key={address}
          ref={address === ready ? frame : undefined}
          title={still ? undefined : m.store_preview()}
          aria-hidden={still || address !== ready || undefined}
          loading={still ? "lazy" : undefined}
          tabIndex={still ? -1 : undefined}
          src={address}
          style={size}
          onLoad={() => {
            if (address === url) setReady(url)
            onLoad?.()
          }}
          className={cn(
            "absolute top-0 left-0 origin-top-left border-0 bg-background",
            address !== ready && "invisible",
          )}
        />
      ))}
    </div>
  )
}
