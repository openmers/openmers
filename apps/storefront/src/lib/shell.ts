import { type LegalLink, loadLegalPages } from "./legalPages"
import { loadMenus, type Menus } from "./menus"
import { loadOffers } from "./offers/loadOffers"
import { previewedOffer } from "./offers/pageOffers"

type Shell = Promise<[Menus, LegalLink[]]>

const loads = new WeakMap<Request, { key: string; shell: Shell }>()

/**
 * Menus and legal links of the page frame, loaded once per request. The layout only renders after the
 * page's own data is ready, so a page calls this first to have both on the way at the same time.
 * Never rejects: both loaders fall back to empty lists.
 */
export function loadShell(request: Request, lang: string, defaultLang: string): Shell {
  const key = `${lang}|${defaultLang}`
  const started = loads.get(request)
  if (started?.key === key) return started.shell
  // on their way too; the layout waits for them
  void loadOffers(request)
  void previewedOffer({ request, url: new URL(request.url) })
  const shell: Shell = Promise.all([
    loadMenus(request, lang),
    loadLegalPages(request, lang, defaultLang),
  ])
  loads.set(request, { key, shell })
  return shell
}
