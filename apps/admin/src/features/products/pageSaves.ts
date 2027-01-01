import { createContext, use, useEffect } from "react"

/** Writes what one part of the page holds; false when it could not and shows why. */
type Save = () => Promise<boolean>
export type PageSaves = Map<string, Save>

export const PageSavesContext = createContext<PageSaves | null>(null)

/** Hands a part's unsaved work to the page's own Save button. Parts are written in the order of their keys. */
export function useSaveWithPage(key: string, save: Save) {
  const saves = use(PageSavesContext)
  useEffect(() => {
    saves?.set(key, save)
    return () => {
      saves?.delete(key)
    }
  }, [saves, key, save])
}

/** Every part is tried, so one refusal does not hold back the others. */
export async function runPageSaves(saves: PageSaves): Promise<boolean> {
  let done = true
  for (const [, save] of [...saves].sort(([a], [b]) => a.localeCompare(b))) {
    if (!(await save())) done = false
  }
  return done
}

/** The page is long: the button may be far from what has to be corrected. */
export const showProblem = () =>
  requestAnimationFrame(() =>
    document
      .querySelector('[aria-invalid="true"], [data-error]')
      ?.scrollIntoView?.({ block: "center" }),
  )
