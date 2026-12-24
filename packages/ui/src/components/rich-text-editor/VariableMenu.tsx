import { type CSSProperties, type RefObject, useEffect, useRef, useState } from "react"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"
import type { OpenMenu } from "./variableMenu"

/** The list under the `@`; the text keeps the focus, so the keys arrive through `onKey`. */
export function VariableMenu({
  menu,
  box,
  onKey,
}: {
  menu: OpenMenu
  box: RefObject<HTMLElement | null>
  onKey: { current: (key: string) => boolean }
}) {
  const { items, pick, close, at } = menu
  const [active, setActive] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const index = Math.min(active, items.length - 1)

  useEffect(() => {
    onKey.current = (key) => {
      const item = items[index]
      if (!item) return false
      if (key === "ArrowDown") setActive((index + 1) % items.length)
      else if (key === "ArrowUp") setActive((index - 1 + items.length) % items.length)
      else if (key === "Enter" || key === "Tab") pick(item)
      else return false
      return true
    }
    list.current?.children[index]?.scrollIntoView?.({ block: "nearest" })
    return () => {
      onKey.current = () => false
    }
  }, [items, index, pick, onKey])

  // Before a dialog around the editor sees it: the first Escape closes this list only.
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      event.stopPropagation()
      close()
    }
    window.addEventListener("keydown", onEscape, true)
    return () => window.removeEventListener("keydown", onEscape, true)
  }, [close])

  const frame = box.current?.getBoundingClientRect()
  if (!at || !frame || items.length === 0) return null
  const place = {
    "--menu-x": `${Math.max(0, Math.min(at.left - frame.left, frame.width - 260))}px`,
    "--menu-y": `${at.bottom - frame.top + 4}px`,
  } as CSSProperties
  return (
    <div
      ref={list}
      role="listbox"
      aria-label={m.variables()}
      data-slot="variable-menu"
      style={place}
      className="squircle absolute top-(--menu-y) left-(--menu-x) z-50 max-h-56 w-64 overflow-y-auto [scrollbar-width:thin] rounded-(--radius-popover) bg-popover p-1 text-popover-foreground shadow-(--elevation-popover)"
    >
      {items.map((item, position) => (
        <button
          key={item.name}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={position === index}
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={() => setActive(position)}
          onClick={() => pick(item)}
          className={cn(
            "squircle block min-h-7 w-full truncate rounded-(--radius-item) px-2 py-1 text-start text-sm",
            position === index && "bg-accent",
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
