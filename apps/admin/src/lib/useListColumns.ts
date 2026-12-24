import { useState } from "react"
import { m } from "../paraglide/messages.js"

export type ListScreen = "products" | "orders" | "customers" | "stock"

const keyOf = (screen: ListScreen) => `openmers-hidden-columns:${screen}`

function stored(screen: ListScreen): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(keyOf(screen)) ?? "[]")
    return Array.isArray(value) ? value.filter((id) => typeof id === "string") : []
  } catch {
    return []
  }
}

/** Columns a person hid in a list, kept in this browser; `columnVisibility` goes to the table. */
export function useListColumns(screen: ListScreen) {
  const [hidden, set] = useState(() => stored(screen))
  const setHidden = (next: string[]) => {
    set(next)
    try {
      localStorage.setItem(keyOf(screen), JSON.stringify(next))
    } catch {
      // storage blocked: the choice lasts until the page is left
    }
  }
  return {
    hidden,
    setHidden,
    columnVisibility: {
      state: Object.fromEntries(hidden.map((id) => [id, false])),
      onColumnVisibilityChange: (state: Record<string, boolean>) =>
        setHidden(Object.keys(state).filter((id) => state[id] === false)),
    },
  }
}
