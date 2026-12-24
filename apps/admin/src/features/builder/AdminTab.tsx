import { useStore } from "@nanostores/react"
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react"
import { adminHref } from "../../lib/basePath"
import { $channel } from "../../lib/channel"
import { type AdminMessage, listenBridge, sendBridge, withEmbedded } from "../../lib/hostBridge"
import { m } from "../../paraglide/messages.js"
import { $adminScreen } from "./adminScreen"
import { $agentChanges } from "./agentChanges"
import { FrameToolbar } from "./FrameToolbar"

const ADMIN_TYPES = ["ready", "routeChanged", "openmers:page"] as const

const REFETCH_EVERY_MS = 5_000

/** The page open in the embedded admin, reported by the iframe for the chat's page context. */
export type AdminPage = { path: string; title?: string }

/** The admin's own screens in embedded mode; the address bar follows the iframe's route. */
export function AdminTab({
  initialPath,
  active,
  onActivate,
  onPage,
}: {
  initialPath: string
  active: boolean
  onActivate: () => void
  onPage?: (page: AdminPage) => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const ready = useRef(false)
  const pendingSearch = useRef(false)
  const current = useRef(initialPath)
  const [path, setPath] = useState(initialPath)
  // `src` only changes on an explicit (re)load; in-frame navigation never touches it.
  const [load, setLoad] = useState({ src: initialPath, key: 0 })
  const agentChanges = useStore($agentChanges)
  const seenChanges = useRef(agentChanges)
  const refetch = useRef<ReturnType<typeof setTimeout>>(undefined)
  const refetchedAt = useRef(0)

  const track = useCallback((next: string) => {
    current.current = next
    setPath(next)
  }, [])

  const reload = useCallback(() => {
    ready.current = false
    setLoad((previous) => ({ src: current.current, key: previous.key + 1 }))
  }, [])

  useEffect(
    () =>
      listenBridge<AdminMessage>(
        window,
        () => frame.current?.contentWindow,
        ADMIN_TYPES,
        (message) => {
          if (message.type === "ready") {
            ready.current = true
            if (pendingSearch.current) {
              pendingSearch.current = false
              sendBridge(frame.current?.contentWindow, { type: "openSearch" })
            }
          } else if (message.type === "openmers:page") {
            onPage?.(
              message.title === undefined
                ? { path: message.path }
                : { path: message.path, title: message.title },
            )
          } else track(message.path)
        },
      ),
    [track, onPage],
  )

  const activate = useEffectEvent(onActivate)

  // Ctrl/Cmd+K outside the iframe opens the embedded search, switching to Admin first when hidden.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k"))
        return
      if (event.defaultPrevented) return
      event.preventDefault()
      if (!active) activate()
      if (ready.current) sendBridge(frame.current?.contentWindow, { type: "openSearch" })
      else pendingSearch.current = true
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [active])

  // The embedded admin reads the channel once at start-up; a host channel switch reloads it in place.
  useEffect(() => $channel.listen(reload), [reload])

  // Agent writes land outside this frame; refetch its data in place so unsaved form input survives. A working
  // agent reports a step every second or two and a screen may load a dozen lists, so the steps in between wait
  // for one refetch, and a hidden screen for the moment it is opened.
  useEffect(() => {
    // oxlint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- follows writes made by the agent, not a click
    if (!active || refetch.current !== undefined || seenChanges.current === agentChanges) return
    refetch.current = setTimeout(
      () => {
        refetch.current = undefined
        refetchedAt.current = Date.now()
        seenChanges.current = $agentChanges.get()
        if (ready.current)
          sendBridge(frame.current?.contentWindow, { type: "dataChanged", keys: [[]] })
      },
      Math.max(0, refetchedAt.current + REFETCH_EVERY_MS - Date.now()),
    )
  }, [agentChanges, active])
  useEffect(() => () => clearTimeout(refetch.current), [])

  const go = useCallback(
    (next: string) => {
      track(next)
      if (ready.current) sendBridge(frame.current?.contentWindow, { type: "navigate", path: next })
      else reload()
    },
    [track, reload],
  )

  useEffect(
    () =>
      $adminScreen.listen((screen) => {
        if (!screen) return
        activate()
        go(screen.path)
      }),
    [go],
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FrameToolbar
        label={m.admin_address()}
        path={path}
        onGo={go}
        onReload={reload}
        onBack={() => frame.current?.contentWindow?.history.back()}
        openHref={adminHref(path)}
      />
      <iframe
        key={load.key}
        ref={frame}
        title={m.admin_screen()}
        src={withEmbedded(adminHref(load.src))}
        className="w-full flex-1 border-0"
      />
    </div>
  )
}
