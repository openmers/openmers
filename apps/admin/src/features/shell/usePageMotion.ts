import { useRouterState } from "@tanstack/react-router"
import { useAnimate } from "motion/react-mini"
import { useLayoutEffect } from "react"

/** Lets the screen come up softly whenever another one opens; the page itself is not mounted anew. */
export function usePageMotion() {
  const [scope, animate] = useAnimate<HTMLDivElement>()
  const path = useRouterState({ select: (state) => state.matches.at(-1)?.pathname })
  // biome-ignore lint/correctness/useExhaustiveDependencies: another path is what starts it
  useLayoutEffect(() => {
    const page = scope.current
    // jsdom has no `animate`
    if (!page?.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const run = animate(
      page,
      { opacity: [0, 1], transform: ["translateY(10px)", "translateY(0px)"] },
      { duration: 0.4, ease: [0.16, 1, 0.3, 1] },
    )
    // a transform left behind would hold every fixed bar inside the page
    const clear = () => {
      page.style.opacity = ""
      page.style.transform = ""
    }
    void run.then(clear)
    return () => {
      run.cancel()
      clear()
    }
  }, [path, scope, animate])
  return scope
}
