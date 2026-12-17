import { useStore } from "@nanostores/react"
import { atom } from "nanostores"
import { useEffect } from "react"

/** Record name for the current detail page; null until a page sets it, so breadcrumbs fall back to the param. */
const $pageTitle = atom<string | null>(null)

export function usePageTitle(title: string | null | undefined) {
  useEffect(() => {
    $pageTitle.set(title ?? null)
    return () => $pageTitle.set(null)
  }, [title])
}

export function useCurrentPageTitle() {
  return useStore($pageTitle)
}
