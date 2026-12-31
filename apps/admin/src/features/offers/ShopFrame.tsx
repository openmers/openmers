import { cn, Skeleton } from "@openmers/ui"
import {
  type ComponentProps,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { listenStoreBridge, sendStoreBridge } from "../../lib/hostBridge"
import { m } from "../../paraglide/messages.js"
import type { Preview } from "./previewUrl"

const STALE = ["openmers:offer:load"] as const

/** One page of the shop. Another `hash` and what it `says` go to the page as it is, without loading it again. */
function Page({
  page,
  hash,
  frame,
  says,
  onStale,
  onLoad,
  ...rest
}: {
  page: string
  hash: string
  frame?: RefObject<HTMLIFrameElement | null>
  onLoad: () => void
} & Omit<Preview, "url"> &
  Omit<ComponentProps<"iframe">, "ref" | "src" | "onLoad">) {
  const own = useRef<HTMLIFrameElement>(null)
  const [src] = useState(hash ? `${page}#${hash}` : page)
  const at = useRef(hash)
  const [loaded, setLoaded] = useState(false)
  const { origin } = new URL(page)
  const said = JSON.stringify(says)
  useEffect(() => {
    // oxlint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- the address belongs to the page inside the frame
    if (at.current === hash) return
    at.current = hash
    // not a new `src`, which the browser's back button would stop at
    own.current?.contentWindow?.location.replace(`${page}#${hash}`)
  }, [page, hash])
  useEffect(() => {
    // oxlint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- tells the page inside the frame
    if (loaded) sendStoreBridge(own.current?.contentWindow, origin, JSON.parse(said))
  }, [loaded, origin, said])
  useEffect(
    () => listenStoreBridge(window, () => own.current?.contentWindow, origin, STALE, onStale),
    [origin, onStale],
  )
  useLayoutEffect(() => {
    if (frame) frame.current = own.current
  }, [frame])
  // biome-ignore lint/a11y/useIframeTitle: named by whoever shows it
  return (
    <iframe
      ref={own}
      src={src}
      onLoad={() => {
        setLoaded(true)
        onLoad()
      }}
      {...rest}
    />
  )
}

/**
 * The shop as wide as `width` says, made smaller until it fits its box. A new address loads behind the
 * old one and takes its place when it is there, so nothing blinks.
 */
export function ShopFrame({
  preview: { url, says, onStale },
  width,
  frame,
  onLoad,
  still = false,
}: {
  preview: Preview
  /** Of the shop's window; `null` = as wide as there is room. */
  width: number | null
  frame?: RefObject<HTMLIFrameElement | null>
  onLoad?: () => void
  /** Only a picture: it cannot be used, and readers pass it over. */
  still?: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState({ width: 0, height: 0 })
  const [page = url, hash = ""] = url.split("#")
  const [ready, setReady] = useState<string | null>(null)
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
      {ready ? null : <Skeleton className="absolute inset-0 size-full rounded-none" />}
      {(ready && ready !== page ? [ready, page] : [page]).map((address) => (
        <Page
          key={address}
          page={address}
          hash={hash}
          says={says}
          onStale={onStale}
          frame={address === (ready ?? page) ? frame : undefined}
          title={still ? undefined : m.store_preview()}
          aria-hidden={still || address !== ready || undefined}
          loading={still ? "lazy" : undefined}
          tabIndex={still ? -1 : undefined}
          style={size}
          onLoad={() => {
            if (address === page) setReady(page)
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
