import { atom } from "nanostores"
import { readStored, writeStored } from "../../lib/storage"

const KEY = "openmers.admin.sideChat"

type SideChat = { open: boolean; sessionId?: string }

function stored(): SideChat {
  const value = readStored(KEY)
  return value === null ? { open: false } : { open: true, sessionId: value || undefined }
}

/** The chat beside the admin's screens; an open one is still there after a reload. */
export const $sideChat = atom<SideChat>(stored())

$sideChat.listen(({ open, sessionId }) => writeStored(KEY, open ? (sessionId ?? "") : null))

/** Without a session it opens where the last chat was, or on a new one. */
export const openSideChat = (sessionId = $sideChat.get().sessionId) =>
  $sideChat.set({ open: true, sessionId })

export const newSideChat = () => $sideChat.set({ open: true })

export const closeSideChat = () => $sideChat.set({ ...$sideChat.get(), open: false })
