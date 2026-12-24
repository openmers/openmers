import { useStore } from "@nanostores/react"
import { atom } from "nanostores"
import { useEffect } from "react"
import type { Crumb } from "../../lib/breadcrumbs"

type PageTitle = { title: string; parent?: Crumb }

/** Record name for the current detail page; null until a page sets it, so breadcrumbs fall back to the param. */
const $pageTitle = atom<PageTitle | null>(null)

/** `parent` is the record page this one was opened from, when the menu does not name it. */
export function usePageTitle(title: string | null | undefined, parent?: Crumb) {
  const label = parent?.label
  const to = parent?.to
  useEffect(() => {
    // Nothing to say leaves the word to a form inside the page.
    if (!title) return
    $pageTitle.set({ title, parent: label ? { label, to } : undefined })
    return () => $pageTitle.set(null)
  }, [title, label, to])
}

export function useCurrentPageTitle() {
  return useStore($pageTitle)
}
