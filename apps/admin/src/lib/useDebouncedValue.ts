import { useEffect, useState } from "react"

/** The value once it has rested for `delay` ms: one request per pause in typing, not per keystroke. */
export function useDebouncedValue(value: string, delay: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}
