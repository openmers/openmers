import { useStore } from "@nanostores/react"
import { cn, Skeleton, SkeletonPage } from "@openmers/ui"
import { useLocation } from "@tanstack/react-router"
import { readStored } from "../../lib/storage"
import { $sideChat } from "../builder/sideChatState"
import { Brand } from "./Brand"
import { FOLDED } from "./Sidebar"

const onDark = "bg-linear-to-r from-sidebar-hover via-sidebar-accent to-sidebar-hover"
const WIDTHS = ["w-20", "w-16", "w-24", "w-20", "w-28", "w-24", "w-16", "w-20", "w-24"]

function MenuRows({ compact = false }: { compact?: boolean }) {
  return WIDTHS.map((width, row) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the rows never change
    <div key={row} className="flex h-8 shrink-0 items-center gap-2.5 px-2.5">
      <Skeleton className={cn("size-4 shrink-0", onDark)} />
      {compact ? null : <Skeleton className={cn("h-3", width, onDark)} />}
    </div>
  ))
}

/** The outline of the whole admin until its first files are here: the menu, the page and the open chat apart. */
export function ShellSkeleton() {
  const inSettings = useLocation({ select: ({ pathname }) => pathname.startsWith("/settings") })
  const chat = useStore($sideChat).open
  const compact = inSettings || readStored(FOLDED) !== null
  return (
    <div data-slot="shell-skeleton" className="flex h-dvh overflow-hidden bg-sidebar">
      <div
        className={cn(
          "flex shrink-0 flex-col gap-1 overflow-hidden px-3 py-2 max-md:hidden",
          compact ? "w-15" : "w-64",
          inSettings && "border-e border-sidebar-border",
        )}
      >
        <Brand compact={compact} className="h-9 shrink-0 px-1.5 text-sidebar-accent-foreground" />
        <Skeleton className={cn("mt-1 mb-3 h-8 shrink-0 rounded-(--radius-inner)", onDark)} />
        <MenuRows compact={compact} />
      </div>
      {inSettings ? (
        <div className="flex w-60 shrink-0 flex-col gap-1 px-3 py-2 max-md:hidden">
          <Skeleton className={cn("mx-2.5 my-3 h-3 w-20 shrink-0", onDark)} />
          <Skeleton className={cn("mb-2 h-7 shrink-0 rounded-(--radius-inner)", onDark)} />
          <MenuRows />
        </div>
      ) : null}
      <div className="min-w-0 flex-1 overflow-hidden bg-background px-4 pt-14 md:my-1 md:me-1 md:rounded-2xl">
        <SkeletonPage />
      </div>
      {chat ? (
        <div className="w-100 shrink-0 py-1 pe-1 max-lg:hidden">
          <div className="flex h-full flex-col justify-between rounded-2xl bg-background p-3">
            <Skeleton className="h-7 w-24 rounded-full" />
            <Skeleton className="h-24 w-full rounded-(--radius-card)" />
          </div>
        </div>
      ) : null}
    </div>
  )
}
