import { useStore } from "@nanostores/react"
import { AnimatePresence, useReducedMotion } from "motion/react"
import * as motion from "motion/react-m"
import { SideChat } from "./SideChat"
import { $sideChat } from "./sideChatState"

/** Makes room for the chat at the end of the screen; a phone gives it all of its room. */
export function SideChatSlot() {
  const { open } = useStore($sideChat)
  const still = useReducedMotion()
  const gone = still ? undefined : { width: 0, opacity: 0 }
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          className="shrink-0 overflow-hidden max-md:fixed max-md:inset-0 max-md:z-40 max-md:w-full! md:max-lg:fixed md:max-lg:inset-y-0 md:max-lg:end-0 md:max-lg:z-40 md:py-1 md:pe-1"
          initial={gone ?? false}
          animate={{ width: 400, opacity: 1 }}
          exit={gone}
          transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <SideChat />
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
