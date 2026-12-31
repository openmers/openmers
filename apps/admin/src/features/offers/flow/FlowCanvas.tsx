import { IconButton } from "@openmers/ui"
import { ChevronRight, Clock, Maximize2, Minus, Plus } from "@openmers/ui/icons"
import { useEffect, useRef, useState } from "react"
import { m } from "../../../paraglide/messages.js"
import type { Preview } from "../previewUrl"
import { FlowCard } from "./FlowCard"
import { canvasSize, lineOf, NODE, placeOf, TRIGGER_HEIGHT } from "./geometry"
import type { Flow, FlowPlace } from "./types"

const LEAST = 0.4
const MOST = 1.25
const within = (zoom: number) => Math.min(MOST, Math.max(LEAST, zoom))

/** The way of a visitor as cards with arrows between them, to be zoomed and scrolled. */
export function FlowCanvas({
  flow,
  previewOf,
  locked,
  onOpen,
  onToggle,
}: {
  flow: Flow
  previewOf: (step: string) => Preview
  locked: boolean
  onOpen: (place: FlowPlace) => void
  onToggle: (key: string, on: boolean) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  // null = as large as fits
  const [chosen, setChosen] = useState<number | null>(null)
  const { width, height } = canvasSize(flow)
  const zoom = chosen ?? (room ? within(Math.min(1, room / width)) : 1)
  useEffect(() => {
    if (!box.current) return
    const watch = new ResizeObserver(([entry]) => setRoom(entry?.contentRect.width ?? 0))
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [])
  const first = flow.nodes.find(({ id }) => id === flow.edges[0]?.to)
  const trigger = {
    left: first ? placeOf(first).left : 0,
    top: 24,
    height: TRIGGER_HEIGHT,
    minWidth: NODE.width,
  }
  const lines = flow.edges.flatMap((edge) => {
    const line = lineOf(edge, flow.nodes)
    return line ? [{ ...edge, ...line, place: { left: line.at.x, top: line.at.y } }] : []
  })
  const outer = { width: width * zoom, height: height * zoom }
  const inner = { width, height, transform: `scale(${zoom})` }
  return (
    <div className="relative">
      {lines.some(({ from, dashed }) => dashed && from !== "trigger") ? (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs">
          <li className="flex items-center gap-2">
            <span aria-hidden className="w-6 border-t border-current" />
            {m.offers_flow_does()}
          </li>
          <li className="flex items-center gap-2">
            <span aria-hidden className="w-6 border-t border-current border-dashed" />
            {m.offers_flow_leaves()}
          </li>
        </ul>
      ) : null}
      {/* left to right in every language, as the arrows are drawn */}
      <div
        ref={box}
        dir="ltr"
        className="flex max-h-160 min-h-96 overflow-auto rounded-lg border bg-muted/50"
      >
        <div style={outer} className="relative m-auto shrink-0">
          <div style={inner} className="absolute top-0 left-0 origin-top-left">
            <svg
              aria-hidden="true"
              width={width}
              height={height}
              className="absolute inset-0 text-muted-foreground"
            >
              <defs>
                <marker
                  id="flow-arrow"
                  viewBox="0 0 8 8"
                  refX="7"
                  refY="4"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M0 0 8 4 0 8z" fill="currentColor" />
                </marker>
              </defs>
              {lines.map(({ from, to, label, d, dashed }) => (
                <path
                  key={`${from}-${to}-${label}`}
                  d={d}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeDasharray={dashed ? "4 4" : undefined}
                  markerEnd="url(#flow-arrow)"
                />
              ))}
            </svg>
            <button
              type="button"
              style={trigger}
              onClick={() => onOpen({ tab: "trigger" })}
              className="absolute flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-full bg-card px-4 text-sm shadow-(--elevation-card) outline-ring hover:bg-muted focus-visible:outline-2"
            >
              <Clock aria-hidden className="size-4 text-muted-foreground" />
              <span className="font-medium">{m.offers_tab_trigger()}</span>
              <span className="text-muted-foreground">{flow.trigger}</span>
              <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
            </button>
            {lines.map(({ from, to, label, place }) =>
              label ? (
                <span
                  key={`${from}-${to}-${label}`}
                  style={place}
                  className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border bg-card px-2 py-0.5 text-muted-foreground text-xs"
                >
                  {label}
                </span>
              ) : null,
            )}
            <ol aria-label={m.offers_flow()}>
              {flow.nodes.map((node) => (
                <FlowCard
                  key={node.id}
                  node={node}
                  preview={previewOf(node.id)}
                  locked={locked}
                  onOpen={onOpen}
                  onToggle={onToggle}
                />
              ))}
            </ol>
          </div>
        </div>
      </div>
      <div className="absolute end-3 bottom-3 flex items-center gap-1 rounded-(--radius-item) bg-card p-1 text-sm shadow-(--elevation-card)">
        <IconButton
          type="button"
          size="small"
          variant="transparent"
          aria-label={m.offers_fit()}
          onClick={() => setChosen(null)}
        >
          <Maximize2 aria-hidden />
        </IconButton>
        <IconButton
          type="button"
          size="small"
          variant="transparent"
          aria-label={m.offers_zoom_out()}
          disabled={zoom <= LEAST}
          onClick={() => setChosen(within(zoom - 0.1))}
        >
          <Minus aria-hidden />
        </IconButton>
        <span className="w-10 text-center tabular-nums">{Math.round(zoom * 100)}%</span>
        <IconButton
          type="button"
          size="small"
          variant="transparent"
          aria-label={m.offers_zoom_in()}
          disabled={zoom >= MOST}
          onClick={() => setChosen(within(zoom + 0.1))}
        >
          <Plus aria-hidden />
        </IconButton>
      </div>
    </div>
  )
}
