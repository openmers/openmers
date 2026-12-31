import { useReducedMotion } from "motion/react"
import * as motion from "motion/react-m"
import type { ComponentProps } from "react"

const EASE = [0.16, 1, 0.3, 1] as const

/** Comes up softly when it appears; `order` lets the parts of a row follow each other. */
export function Rise({
  order = 0,
  ...rest
}: ComponentProps<typeof motion.div> & { order?: number }) {
  const still = useReducedMotion()
  return (
    <motion.div
      initial={still ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE, delay: order * 0.04 }}
      {...rest}
    />
  )
}
