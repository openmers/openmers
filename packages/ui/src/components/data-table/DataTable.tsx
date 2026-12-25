import { Fragment, type ReactNode } from "react"
import { Inbox, Search } from "../../icons"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"
import { Button } from "../button/Button"
import {
  CommandBar,
  CommandBarBar,
  CommandBarCommand,
  CommandBarSeparator,
  CommandBarValue,
} from "../command-bar/CommandBar"
import { Empty } from "../empty"
import { Input } from "../input/Input"
import { Skeleton } from "../skeleton"
import { TablePagination } from "../table/TablePagination"
import { Text } from "../text/Text"
import { DataTableContext, useDataTableContext } from "./context"
import { DataTableFilterBar } from "./DataTableFilterBar"
import type { DataTableInstance } from "./table-types"
import type {
  DataTableEmptyState,
  DataTableEmptyStateContent,
  DataTableEmptyStateProps,
  DataTableRowData,
} from "./types"

export function DataTable<TData extends DataTableRowData>({
  instance,
  className,
  children,
}: {
  instance: DataTableInstance<TData>
  className?: string
  children?: ReactNode
}) {
  return (
    <DataTableContext value={instance as unknown as DataTableInstance}>
      <div className={cn("relative flex min-h-0 flex-1 flex-col", className)}>{children}</div>
    </DataTableContext>
  )
}

/** Renders cell/header content; kept for parity with custom renderers that import it. */
export function DataTableContent({ content }: { content: ReactNode }) {
  return <>{content ?? ""}</>
}

export function DataTableToolbar({
  className,
  children,
  translations,
  filterBarContent,
  alwaysShowFilterBar,
}: {
  className?: string
  children?: ReactNode
  translations?: { clearAll?: string; sort?: string; columns?: string }
  filterBarContent?: ReactNode
  alwaysShowFilterBar?: boolean
}) {
  return (
    <div className="flex flex-col">
      <div className={cn("flex flex-wrap items-center gap-2 pb-3", className)}>{children}</div>
      <DataTableFilterBar
        clearAllFiltersLabel={translations?.clearAll}
        alwaysShow={alwaysShowFilterBar}
      >
        {filterBarContent}
      </DataTableFilterBar>
    </div>
  )
}

export function DataTableSearch({
  autoFocus,
  className,
  placeholder,
}: {
  autoFocus?: boolean
  className?: string
  placeholder?: string
}) {
  const instance = useDataTableContext()
  if (!instance.enableSearch) return null
  if (instance.showSkeleton) return <Skeleton className="h-7 w-[128px]" />
  return (
    <Input
      size="small"
      type="search"
      value={instance.getSearch()}
      onChange={(event) => instance.onSearchChange(event.currentTarget.value)}
      className={cn({ "pe-8": instance.isLoading }, className)}
      autoFocus={autoFocus}
      placeholder={placeholder}
      aria-label={placeholder ?? m.search()}
    />
  )
}

export function DataTablePagination({
  translations,
}: {
  translations?: { of?: string; results?: string; pages?: string; prev?: string; next?: string }
}) {
  const instance = useDataTableContext()
  if (!instance.enablePagination) return null
  if (instance.showSkeleton) {
    return (
      <div>
        <div className="flex items-center justify-between p-4">
          <Skeleton className="h-7 w-[138px]" />
          <div className="flex items-center gap-x-2">
            <Skeleton className="h-7 w-24" />
            <Skeleton className="h-7 w-11" />
            <Skeleton className="h-7 w-11" />
          </div>
        </div>
      </div>
    )
  }
  if (instance.rowCount === undefined) {
    return (
      <div className="flex w-full items-center justify-end gap-1.5 px-3 py-2">
        <Button
          type="button"
          variant="secondary"
          onClick={instance.previousPage}
          disabled={!instance.getCanPreviousPage()}
        >
          {translations?.prev ?? m.prev()}
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={instance.nextPage}
          disabled={!instance.getCanNextPage()}
        >
          {translations?.next ?? m.next()}
        </Button>
      </div>
    )
  }
  return (
    <TablePagination
      className="shrink-0"
      translations={translations}
      canNextPage={instance.getCanNextPage()}
      canPreviousPage={instance.getCanPreviousPage()}
      pageCount={instance.getPageCount() ?? 0}
      count={instance.rowCount}
      nextPage={instance.nextPage}
      previousPage={instance.previousPage}
      pageIndex={instance.pageIndex}
      pageSize={instance.pageSize}
    />
  )
}

export function DataTableCommandBar({
  selectedLabel,
}: {
  selectedLabel?: ((count: number) => string) | string
}) {
  const instance = useDataTableContext()
  const commands = instance.getCommands()
  const rowSelection = instance.getRowSelection()
  const count = Object.keys(rowSelection ?? {}).length
  const open = commands.length > 0 && count > 0
  const label = typeof selectedLabel === "function" ? selectedLabel(count) : selectedLabel
  if (commands.length === 0) return null
  return (
    <CommandBar open={open}>
      <CommandBarBar>
        {selectedLabel && (
          <>
            <CommandBarValue>{label}</CommandBarValue>
            <CommandBarSeparator />
          </>
        )}
        {commands.map((command, index) => (
          <Fragment key={command.label}>
            <CommandBarCommand
              action={() => command.action(rowSelection)}
              label={command.label}
              shortcut={command.shortcut}
              disabled={!open}
            />
            {index < commands.length - 1 && <CommandBarSeparator />}
          </Fragment>
        ))}
      </CommandBarBar>
    </CommandBar>
  )
}

export function DataTableEmptyStateDisplay({
  state,
  props,
}: {
  state: DataTableEmptyState
  props?: DataTableEmptyStateProps
}) {
  if (state === "POPULATED") return null
  // A search that finds nothing says so even where the page has no words of its own for it.
  const filtered: DataTableEmptyStateContent = {
    icon: Search,
    heading: m.no_results(),
    description: m.no_results_hint(),
  }
  const { icon, heading, description, action } =
    (state === "EMPTY" ? props?.empty : (props?.filtered ?? filtered)) ?? {}
  return (
    <Empty
      icon={icon ?? (state === "EMPTY" ? Inbox : Search)}
      title={heading}
      description={description}
      className="min-h-[250px]"
    >
      {action}
    </Empty>
  )
}
