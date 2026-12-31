import { useStore } from "@nanostores/react"
import { cn } from "@openmers/ui"
import { AnimatePresence, useIsPresent, useReducedMotion } from "motion/react"
import * as motion from "motion/react-m"
import type { ReactNode } from "react"
import { SideChat } from "./SideChat"
import { $sideChat } from "./sideChatState"

/** The panel cut along its outer edge, `edge(0)` at the top to `edge(1)` at the bottom, in percent. */
function cut(edge: (down: number) => number) {
  const x = (value: number) => `${document.dir === "rtl" ? value : 100 - value}%`
  const outer = Array.from(
    { length: 13 },
    (_, step) => `${x(edge(step / 12))} ${(step / 12) * 100}%`,
  )
  return `polygon(${[...outer, `${x(100)} 100%`, `${x(100)} 0%`].join(", ")})`
}

const whole = () => 0
const neck = (down: number) => 82 * down * down * (3 - 2 * down)
const thread = (down: number) => 70 + 20 * down

/** Its shadow tells the leaving panel from the page, which is as white. */
function Shade({ children }: { children: ReactNode }) {
  const leaving = !useIsPresent()
  return (
    <div className={cn("absolute inset-y-0 end-0 w-full md:w-100", leaving && "drop-shadow-2xl")}>
      {children}
    </div>
  )
}

const TIMES = [0, 0.4, 1]

/**
 * Makes room for the chat at the end of the screen; a phone gives it all of its room. A closed chat is
 * drawn down to the bar at the bottom of the screen, and comes out of it again.
 */
export function SideChatSlot() {
  const { open } = useStore($sideChat)
  const still = useReducedMotion()
  const away = still ? undefined : { width: 0 }
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          className="relative z-40 shrink-0 max-md:fixed max-md:inset-0 max-md:w-full! md:max-lg:fixed md:max-lg:inset-y-0 md:max-lg:end-0"
          initial={away ?? false}
          animate={{ width: 400 }}
          exit={away}
          transition={{ duration: 0.45, ease: [0.4, 0, 0.2, 1] }}
        >
          <Shade>
            <motion.div
              className="size-full origin-bottom md:py-1 md:pe-1"
              initial={still ? false : { clipPath: cut(thread), scaleY: 0, opacity: 0 }}
              animate={{
                clipPath: still ? cut(whole) : [cut(thread), cut(neck), cut(whole)],
                scaleY: still ? 1 : [0, 0.8, 1],
                opacity: 1,
                transitionEnd: { clipPath: "none" },
              }}
              {...(still
                ? {}
                : {
                    exit: {
                      clipPath: [cut(whole), cut(neck), cut(thread)],
                      scaleY: [1, 0.92, 0],
                      opacity: [1, 1, 0.4],
                      transition: { duration: 0.55, times: TIMES, ease: ["easeOut", "easeIn"] },
                    },
                  })}
              transition={{ duration: 0.45, ease: "easeOut" }}
            >
              <SideChat />
            </motion.div>
          </Shade>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
