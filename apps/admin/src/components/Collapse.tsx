import { AnimatePresence, useReducedMotion } from "motion/react"
import * as motion from "motion/react-m"
import type { ReactNode } from "react"

/** Opens and closes its content by height; closed, it is not in the page. */
export function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  const still = useReducedMotion()
  // without motion there is nothing to wait for
  if (still) return open ? <div className="flex shrink-0 flex-col">{children}</div> : null
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          className="flex shrink-0 flex-col overflow-hidden"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
