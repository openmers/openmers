import { getLocale } from "../paraglide/runtime.js"

/** Lower case by the panel's language: Turkish `İ` and `I` have their own small letters. */
export const lower = (text: string) => text.toLocaleLowerCase(getLocale())
