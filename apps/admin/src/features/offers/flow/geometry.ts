import type { Flow, FlowEdge, FlowNode } from "./types"

export const NODE = { width: 232, height: 212 }
const GAP = { x: 104, y: 72 }
/** Room above the first row, for the trigger. */
const TOP = 104
const PAD = 24
export const TRIGGER_HEIGHT = 40

export const placeOf = ({ col, row }: Pick<FlowNode, "col" | "row">) => ({
  left: PAD + col * (NODE.width + GAP.x),
  top: PAD + TOP + row * (NODE.height + GAP.y),
})

export function canvasSize({ nodes }: Flow) {
  const last = (key: "col" | "row") => Math.max(0, ...nodes.map((node) => node[key]))
  const { left, top } = placeOf({ col: last("col"), row: last("row") })
  return { width: left + NODE.width + PAD, height: top + NODE.height + PAD }
}

export type Line = { d: string; at: { x: number; y: number } }

/** The line of an arrow around the cards, and where its words stand. */
export function lineOf(edge: FlowEdge, nodes: readonly FlowNode[]): Line | null {
  const to = nodes.find(({ id }) => id === edge.to)
  if (!to) return null
  const end = placeOf(to)
  const middle = NODE.height / 2
  const center = NODE.width / 2
  if (edge.from === "trigger") {
    const x = end.left + center
    const y = PAD + TRIGGER_HEIGHT
    return { d: `M${x} ${y}V${end.top}`, at: { x, y } }
  }
  const from = nodes.find(({ id }) => id === edge.from)
  if (!from) return null
  const start = placeOf(from)
  const right = start.left + NODE.width
  // back to an earlier one: under the cards
  if (from.row === to.row && to.col < from.col) {
    const under = start.top + NODE.height
    const [out, into] = [start.left + 32, end.left + center]
    return {
      d: `M${out} ${under}V${under + 32}H${into}V${under}`,
      at: { x: (out + into) / 2, y: under + 32 },
    }
  }
  // straight down
  if (from.col === to.col) {
    const x = start.left + center
    const y = start.top + NODE.height
    return { d: `M${x} ${y}V${end.top}`, at: { x, y: (y + end.top) / 2 } }
  }
  // to a lower row: down first, then across
  if (to.row > from.row) {
    const x = start.left + center
    const y = end.top + middle
    return {
      d: `M${x} ${start.top + NODE.height}V${y}H${end.left}`,
      at: { x: (Math.max(right, x) + end.left) / 2, y },
    }
  }
  const y = start.top + middle
  // to a higher row: across, up in the gap before it
  if (to.row < from.row) {
    const x = end.left - GAP.x / 2
    return { d: `M${right} ${y}H${x}V${end.top + middle}H${end.left}`, at: { x, y } }
  }
  const between = nodes.some(
    (one) => one.row === from.row && one.col > from.col && one.col < to.col,
  )
  if (!between) return { d: `M${right} ${y}H${end.left}`, at: { x: (right + end.left) / 2, y } }
  // over the cards between them
  const over = start.top - 28
  const [out, into] = [start.left + NODE.width - 32, end.left + 32]
  return {
    d: `M${out} ${start.top}V${over}H${into}V${end.top}`,
    at: { x: (out + into) / 2, y: over },
  }
}
