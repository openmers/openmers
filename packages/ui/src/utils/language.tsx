import { Direction } from "radix-ui"
import type { ReactNode } from "react"
import { getLocale, getTextDirection, isLocale, setLocale } from "../paraglide/runtime.js"

/** The language of the page and of the kit's own texts, dates and numbers; English until it is set. */
export function setUiLanguage(language: string): void {
  const base = language.toLowerCase().split("-")[0]
  if (isLocale(base)) void setLocale(base, { reload: false })
  document.documentElement.lang = language
  document.documentElement.dir = getTextDirection(getLocale())
}

/** Menus, tabs and sliders follow the reading direction of the kit's language. */
export function UiDirection({ children }: { children: ReactNode }) {
  return <Direction.Provider dir={getTextDirection(getLocale())}>{children}</Direction.Provider>
}
