import { cn, IconButton } from "@openmers/ui"
import { ChevronLeft } from "@openmers/ui/icons"
import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { buildBreadcrumbs, navIconOf } from "../../lib/breadcrumbs"
import { m } from "../../paraglide/messages.js"
import { StoreAppIcon } from "../storeApps/StoreAppIcon"
import { useAppsMenu } from "../storeApps/useAppsMenu"
import { ChannelSelector } from "./ChannelSelector"
import { UserMenu } from "./UserMenu"
import { useCurrentPageTitle } from "./usePageTitle"

type Props = {
  embedded?: boolean
  /** Navigation button for narrow screens; stays available in the embedded frame. */
  menu?: ReactNode
}

/** Sticky white top bar with a history back button, breadcrumbs, the channel and the user menu. */
export function PageHeader({ embedded = false, menu }: Props) {
  const pathname = useLocation({ select: (location) => location.pathname })
  const router = useRouter()
  const navigate = useNavigate()
  const page = useCurrentPageTitle()
  const app = useAppsMenu().find(({ key }) => pathname === `/apps/${key}`)
  if (embedded) return menu ? <div className="px-4 pt-3 md:hidden">{menu}</div> : null

  const Icon = navIconOf(pathname)
  const crumbs = buildBreadcrumbs(pathname, page?.title, page?.parent)
  const fallback = crumbs.find((crumb) => crumb.to)?.to ?? "/home"
  const goBack = () => {
    if (router.history.canGoBack()) router.history.back()
    else void navigate({ to: fallback })
  }

  return (
    <header className="sticky top-0 z-20 flex min-h-13 items-center gap-2 bg-linear-to-b from-background from-70% to-transparent px-4 py-3">
      {menu}
      <IconButton type="button" aria-label={m.go_back()} className="shrink-0" onClick={goBack}>
        <ChevronLeft />
      </IconButton>
      <nav aria-label={m.breadcrumb()} className="min-w-0">
        <ol className="flex min-w-0 items-center gap-1.5">
          {crumbs.map((crumb, index) => (
            <li
              key={`${crumb.to ?? "page"}-${crumb.label}`}
              // A phone has room for the area and the page; the pages between are one step back.
              className={cn(
                "flex min-w-0 items-center gap-1.5",
                index > 0 && index < crumbs.length - 1 && "max-md:hidden",
              )}
            >
              {index > 0 ? (
                <span aria-hidden="true" className="text-sm text-muted-foreground">
                  /
                </span>
              ) : app ? (
                <StoreAppIcon icon={app.icon} className="size-5" />
              ) : Icon ? (
                <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              ) : null}
              {crumb.to ? (
                <Link
                  to={crumb.to}
                  className="truncate text-sm text-muted-foreground hover:text-foreground"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-sm font-medium truncate text-foreground">
                  {crumb.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="ms-auto flex shrink-0 items-center gap-3">
        <ChannelSelector />
        <UserMenu />
      </div>
    </header>
  )
}
