import { useEffect, useRef } from "react"

/** Keeps a list at its newest entry while it grows, unless the reader scrolled up. */
export function useStickToBottom(first: unknown, second: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  const stuck = useRef(true)
  // biome-ignore lint/correctness/useExhaustiveDependencies: the content is what changes the height
  useEffect(() => {
    const list = ref.current
    if (list && stuck.current) list.scrollTop = list.scrollHeight
  }, [first, second])
  const onScroll = () => {
    const list = ref.current
    if (list) stuck.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80
  }
  return { ref, onScroll }
}
