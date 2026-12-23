import { type NavigateOptions, useNavigate, useRouter } from "@tanstack/react-router"
import { useEffect, useRef } from "react"

/** Long enough that moving across the table asks for nothing. */
const REST_MS = 80

/** Opens a table row's record on click, and starts loading it once the pointer rests on the row. */
export function useRowLink<Row>(linkOf: (row: Row) => NavigateOptions) {
  const navigate = useNavigate()
  const router = useRouter()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return {
    onRowClick: (_event: MouseEvent, row: Row) => void navigate(linkOf(row)),
    onRowPoint: (row: Row | null) => {
      clearTimeout(timer.current)
      if (row) timer.current = setTimeout(() => void router.preloadRoute(linkOf(row)), REST_MS)
    },
  }
}
