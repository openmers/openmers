import { useRouterState } from "@tanstack/react-router"
import { AnimatePresence, useReducedMotion } from "motion/react"
import * as motion from "motion/react-m"

/** A thin line at the top while the next screen loads. */
export function NavProgress() {
  const waiting = useRouterState({ select: (state) => state.status === "pending" })
  const still = useReducedMotion()
  if (still) return null
  return (
    <AnimatePresence>
      {waiting ? (
        <motion.div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-linear-to-r from-chart-1 via-chart-2 to-chart-4 rtl:origin-right"
          initial={{ scaleX: 0 }}
          animate={{
            scaleX: 0.92,
            transition: { duration: 2.4, delay: 0.1, ease: [0.1, 0.7, 0.2, 1] },
          }}
          exit={{ scaleX: 1, opacity: 0, transition: { duration: 0.25 } }}
        />
      ) : null}
    </AnimatePresence>
  )
}
