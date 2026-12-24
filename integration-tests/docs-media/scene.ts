import type { Locator, Page } from "playwright-core"
import type { Camera } from "./camera"
import type { Lang } from "./demo"

/** What a scene works with. Labels come from the panel's own texts, so a renamed button is followed. */
export type Stage = {
  page: Page
  cam: Camera
  lang: Lang
  /** A text of the panel in the language being filmed. */
  t: (key: string, values?: Record<string, string>) => string
  /** The words typed into the form. */
  say: (en: string, tr: string) => string
  id: (id: string) => Locator
  button: (key: string, values?: Record<string, string>) => Locator
  link: (key: string, values?: Record<string, string>) => Locator
  /** A page of the side menu; the settings menu opens first when it is needed. */
  menu: (path: string) => Promise<void>
}

export type Scene = {
  /** Name of the files: `<id>.webp` and `<id>-1.webp`… */
  id: string
  /** Panel page it starts on; the overview when missing. */
  from?: string
  film: (set: Stage) => Promise<void>
}
