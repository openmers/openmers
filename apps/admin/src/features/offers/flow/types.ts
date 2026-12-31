import type { LucideIcon } from "@openmers/ui/icons"

/** One card on the canvas. */
export type FlowNode = {
  id: string
  col: number
  row: number
  title: string
  icon?: LucideIcon
  /** Its place in the way of a visitor. */
  number?: number
  /** Below the picture: when it comes. */
  foot: string
  /** In place of a picture of the shop. */
  text?: string
  count?: string
  /** Off ones stand in the way too, so it can be seen that they exist. */
  on: boolean
  /** Setting that turns it on and off. */
  toggle?: string
  /** What a click opens. */
  opens?: FlowPlace
}

/** Where the settings of a card are: a step of the way, or another part of the editor. */
export type FlowPlace = { step: string } | { tab: "trigger" } | { step: string; part: "discount" }

export type FlowEdge = { from: string; to: string; label?: string; dashed?: boolean }

export type Flow = {
  title: string
  /** When it all starts, in one line. */
  trigger: string
  nodes: FlowNode[]
  edges: FlowEdge[]
}
