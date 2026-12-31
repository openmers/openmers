import * as motion from "motion/react-m"
import face from "../../assets/mascot.png"

const REST = { duration: 4, repeat: Number.POSITIVE_INFINITY, times: [0, 0.9, 0.95, 1] }
const LOOK = { duration: 2.4, repeat: Number.POSITIVE_INFINITY, ease: "easeInOut" } as const

/** The face of the assistant: it blinks, and looks around while it thinks. Decorative. */
export function Mascot({
  thinking = false,
  still = false,
  className,
}: {
  thinking?: boolean
  /** As a plain icon, for places that stay on screen. */
  still?: boolean
  className: string
}) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <image href={face} width="100" height="100" />
      <motion.g
        key={thinking ? "thinking" : "rest"}
        className="fill-white"
        {...(still
          ? {}
          : thinking
            ? { animate: { x: [0, -10, -10, 10, 10, 0] }, transition: LOOK }
            : { animate: { scaleY: [1, 1, 0.1, 1] }, transition: REST })}
      >
        <rect x="33" y="50" width="10" height="22" rx="5" />
        <rect x="57" y="50" width="10" height="22" rx="5" />
      </motion.g>
    </svg>
  )
}
