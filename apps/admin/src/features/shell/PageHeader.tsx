import { IconButton } from "@openmers/ui"
import { ArrowLeft, ChevronRight } from "@openmers/ui/icons"
import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { buildBreadcrumbs } from "../../lib/breadcrumbs"
import { useCurrentPageTitle } from "./usePageTitle"

type Props = {
  embedded?: boolean
  /** Right-side slot for page actions. */
  actions?: ReactNode
}

/** Sticky white top bar with a history back button, breadcrumbs and an optional actions slot. */
export function PageHeader({ embedded = false, actions }: Props) {
  const pathname = useLocation({ select: (location) => location.pathname })
  const router = useRouter()
  const navigate = useNavigate()
  const title = useCurrentPageTitle()
  if (embedded) return null

  const crumbs = buildBreadcrumbs(pathname, title ?? undefined)
  const fallback = crumbs.find((crumb) => crumb.to)?.to ?? "/home"
  const goBack = () => {
    if (router.history.canGoBack()) router.history.back()
    else void navigate({ to: fallback })
  }

  return (
    <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-white px-6 py-3">
      <IconButton
        type="button"
        variant="transparent"
        size="base"
        aria-label="Go back"
        className="shrink-0 rounded-full"
        onClick={goBack}
      >
        <ArrowLeft />
      </IconButton>
      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex min-w-0 items-center gap-1.5">
          {crumbs.map((crumb, index) => (
            <li
              key={`${crumb.to ?? "page"}-${crumb.label}`}
              className="flex min-w-0 items-center gap-1.5"
            >
              {index > 0 ? (
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
              ) : null}
              {crumb.to ? (
                <Link
                  to={crumb.to}
                  className="txt-compact-small text-muted-foreground hover:text-foreground"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  aria-current="page"
                  className="txt-compact-small-plus truncate text-foreground"
                >
                  {crumb.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>
    </header>
  )
}
