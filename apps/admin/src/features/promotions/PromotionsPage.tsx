import {
  Alert,
  Button,
  buttonVariants,
  createDataTableCommandHelper,
  DataTable,
  DataTableCommandBar,
  DataTablePagination,
  type DataTableRowSelectionState,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useDataTable,
} from "@openmers/ui"
import { Download, Percent, Plus } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { OptionIcon } from "../../components/OptionIcon"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { useRowLink } from "../../lib/useRowLink"
import { m } from "../../paraglide/messages.js"
import { useCsvExport } from "../reports/useCsvExport"
import { promotionColumns, selectablePromotionColumns } from "./promotionColumns"
import type { PromotionListItem } from "./promotionsForm"
import { useSwitchPromotions } from "./useSwitchPromotions"

export const PROMOTIONS_PAGE_SIZE = 20

const ALL = "all"

const command = createDataTableCommandHelper().command

export function PromotionsPage() {
  const pages = useCursorPages(PROMOTIONS_PAGE_SIZE)
  const rowLink = useRowLink<PromotionListItem>((row) => ({
    to: "/promotions/$promotionId",
    params: { promotionId: row.publicId },
  }))
  const { can } = usePermissions()
  const exportCsv = useCsvExport()
  const [enabled, setEnabled] = useState<boolean | undefined>()
  const [q, setQ] = useState("")
  const [selection, setSelection] = useState<DataTableRowSelectionState>({})
  const switchAll = useSwitchPromotions(() => setSelection({}))
  const canWrite = can("promotions:write")
  const query = useQuery({
    ...rpc.admin.promotions.list.queryOptions({
      input: {
        cursor: pages.cursor,
        limit: PROMOTIONS_PAGE_SIZE,
        enabled,
        q: q.trim() || undefined,
      },
    }),
    placeholderData: keepPreviousData,
  })
  const rows = query.data?.items ?? []
  const turn = (on: boolean) =>
    switchAll.mutate({ rows: rows.filter((row) => selection[row.publicId]), enabled: on })
  const refilter = () => {
    setSelection({})
    pages.reset()
  }
  const instance = useDataTable({
    data: rows,
    columns: canWrite ? selectablePromotionColumns : promotionColumns,
    getRowId: (row) => row.publicId,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor, () => setSelection({})),
    hasNextPage: Boolean(query.data?.nextCursor),
    search: {
      state: q,
      onSearchChange: (next) => {
        setQ(next)
        refilter()
      },
    },
    rowSelection: canWrite
      ? { state: selection, onRowSelectionChange: setSelection, enableRowSelection: true }
      : undefined,
    commands: canWrite
      ? [
          command({ label: m.turn_on(), shortcut: "o", action: () => turn(true) }),
          command({ label: m.turn_off(), shortcut: "f", action: () => turn(false) }),
        ]
      : undefined,
    ...rowLink,
  })

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = canWrite ? (
    <Link to="/promotions/new" className={buttonVariants({ size: "small", variant: "secondary" })}>
      <Plus aria-hidden />
      {m.new_promotion()}
    </Link>
  ) : null

  return (
    <DataTable instance={instance}>
      <DataTableToolbar className="flex-wrap gap-2">
        <Heading level="h2" className="me-auto">
          {m.promotions()}
        </Heading>
        <DataTableSearch
          className="w-64 min-w-0 max-w-full"
          placeholder={m.search_name_code_or_tag()}
        />
        <Select
          size="small"
          value={enabled === undefined ? ALL : String(enabled)}
          onValueChange={(value) => {
            setEnabled(value === ALL ? undefined : value === "true")
            refilter()
          }}
        >
          <SelectTrigger aria-label={m.enabled_filter()} className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>
              <OptionIcon of="all" />
              {m.all_promotions()}
            </SelectItem>
            <SelectItem value="true">
              <OptionIcon of="enabled" />
              {m.enabled()}
            </SelectItem>
            <SelectItem value="false">
              <OptionIcon of="disabled" />
              {m.disabled()}
            </SelectItem>
          </SelectContent>
        </Select>
        {can("reports:read") ? (
          <Button
            size="small"
            variant="secondary"
            isLoading={exportCsv.isPending}
            onClick={() => exportCsv.mutate({ kind: "promotions" })}
          >
            <Download aria-hidden />
            {m.export_csv()}
          </Button>
        ) : null}
        {empty ? null : create}
      </DataTableToolbar>
      {query.error ? (
        <Alert variant="error" className="m-6">
          {toApiError(query.error).message}
        </Alert>
      ) : (
        <DataTableTable
          emptyState={{
            empty: {
              icon: Percent,
              action: create,
              heading: m.no_promotions(),
              description: m.promotions_for_the_active_channel_appear_here(),
            },
          }}
        />
      )}
      <DataTablePagination />
      <DataTableCommandBar selectedLabel={(count) => m.selected({ count })} />
    </DataTable>
  )
}
