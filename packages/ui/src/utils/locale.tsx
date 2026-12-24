import { createContext, type ReactNode, useContext } from "react"
import { getLocale } from "../paraglide/runtime.js"

const LocaleContext = createContext<string | undefined>(undefined)

/** Sets the default locale of date and time components below it (e.g. the store language). */
export function LocaleProvider({ locale, children }: { locale: string; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
}

/** Locale from the nearest `LocaleProvider`, else the kit's own language. */
export function useLocale(): string {
  return useContext(LocaleContext) ?? getLocale()
}
