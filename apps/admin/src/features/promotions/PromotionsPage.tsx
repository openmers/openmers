import {
  Alert,
  Button,
  buttonVariants,
  createDataTableColumnHelper,
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Heading,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatusBadge,
  useDataTable,
} from "@openmers/ui"
import { Percent } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { useRowLink } from "../../lib/useRowLink"
import { m } from "../../paraglide/messages.js"
import { useCsvExport } from "../reports/useCsvExport"
import { PromotionChannelsCell } from "./PromotionChannelsCell"
import type { PromotionListItem } from "./promotionsForm"
import { ACTION_DEFS, CONDITION_DEFS, findDef } from "./promotionsRules"

export const PROMOTIONS_PAGE_SIZE = 20

const ALL = "all"

const column = createDataTableColumnHelper<PromotionListItem>()

type Status = { color: "green" | "orange" | "grey"; label: string }

/** What buyers see of it right now; enabled alone does not say that its dates are over. */
function statusOf({ enabled, startsAt, endsAt }: PromotionListItem): Status {
  if (!enabled) return { color: "grey", label: m.disabled() }
  if (endsAt !== null && endsAt <= Date.now()) return { color: "grey", label: m.expired() }
  if (startsAt !== null && startsAt > Date.now()) return { color: "orange", label: m.scheduled() }
  return { color: "green", label: m.active() }
}

const labels = (defs: typeof ACTION_DEFS, codes: string[]) =>
  codes.map((code) => findDef(defs, code)?.label ?? code).join(", ")

const COMBINES = { product: m.products(), order: m.orders(), shipping: m.shipping() }
const columns = [
  column.accessor("name", { header: m.name() }),
  column.accessor("couponCode", {
    header: m.coupon_code(),
    cell: ({ row }) =>
      row.original.couponCode ??
      (row.original.uniqueCodes ? m.one_time_codes() : m.applies_by_itself()),
  }),
  column.accessor("actionCodes", {
    header: m.type(),
    cell: ({ row }) => labels(ACTION_DEFS, row.original.actionCodes) || "—",
  }),
  column.accessor("conditionCodes", {
    header: m.only_for(),
    cell: ({ row }) => labels(CONDITION_DEFS, row.original.conditionCodes) || m.everyone(),
  }),
  column.accessor("enabled", {
    header: m.status(),
    cell: ({ row }) => {
      const { color, label } = statusOf(row.original)
      return <StatusBadge color={color}>{label}</StatusBadge>
    },
  }),
  column.accessor("startsAt", {
    header: m.starts(),
    cell: ({ row }) => (row.original.startsAt ? formatDate(row.original.startsAt) : "—"),
  }),
  column.accessor("endsAt", {
    header: m.ends(),
    cell: ({ row }) => (row.original.endsAt ? formatDate(row.original.endsAt) : "—"),
  }),
  column.accessor("used", {
    header: m.usage(),
    cell: ({ row }) => `${row.original.used} / ${row.original.usageLimit ?? "∞"}`,
  }),
  column.accessor("combinesWith", {
    header: m.combines_with(),
    cell: ({ row }) => {
      const { combinesWith, stackable } = row.original
      const kinds = combinesWith?.map((kind) => COMBINES[kind]).join(", ")
      return kinds ?? (stackable ? m.any_other() : "—")
    },
  }),
  column.display({
    id: "channels",
    header: m.channels(),
    cell: ({ row }) => <PromotionChannelsCell publicId={row.original.publicId} />,
  }),
]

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
  const instance = useDataTable({
    data: query.data?.items ?? [],
    columns,
    getRowId: (row) => row.publicId,
    isLoading: query.isPending,
    pagination: pages.pagination(query.data?.nextCursor),
    hasNextPage: Boolean(query.data?.nextCursor),
    search: {
      state: q,
      onSearchChange: (next) => {
        setQ(next)
        pages.reset()
      },
    },
    ...rowLink,
  })

  // An empty list offers it itself.
  const empty = query.data?.items.length === 0
  const create = can("promotions:write") ? (
    <Link to="/promotions/new" className={buttonVariants({ size: "small", variant: "secondary" })}>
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
          placeholder={m.search_name_or_code()}
        />
        <Select
          size="small"
          value={enabled === undefined ? ALL : String(enabled)}
          onValueChange={(value) => {
            setEnabled(value === ALL ? undefined : value === "true")
            pages.reset()
          }}
        >
          <SelectTrigger aria-label={m.enabled_filter()} className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{m.all_promotions()}</SelectItem>
            <SelectItem value="true">{m.enabled()}</SelectItem>
            <SelectItem value="false">{m.disabled()}</SelectItem>
          </SelectContent>
        </Select>
        {can("reports:read") ? (
          <Button
            size="small"
            variant="secondary"
            isLoading={exportCsv.isPending}
            onClick={() => exportCsv.mutate({ kind: "promotions" })}
          >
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
    </DataTable>
  )
}
