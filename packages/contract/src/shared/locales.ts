/** Languages Openmers has its own texts in; `pnpm check:messages` holds the message files to it. */
export const LOCALES = ["en", "tr", "ar"] as const
export type AppLocale = (typeof LOCALES)[number]
