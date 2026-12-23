import { atom } from "nanostores"

/** The admin screen the chat asks the workspace to show; a new object each time, so asking twice works. */
export const $adminScreen = atom<{ path: string } | null>(null)

export const showAdminScreen = (path: string) => $adminScreen.set({ path })
