import {
  Alert,
  Button,
  Checkbox,
  Container,
  Heading,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useMemo, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { RecoverableDraftsTable } from "./RecoverableDraftsTable"

type DraftKind = "product" | "promotion" | "paymentMethod"
type Draft = {
  kind: DraftKind
  publicId: string
  name: string
  sessionId: string
  createdAt: number
}
type PublishResult = { kind: DraftKind; publicId: string; ok: boolean; error?: string }
const KIND_LABEL: Record<DraftKind, string> = {
  product: m.product(),
  promotion: m.promotion(),
  paymentMethod: m.payment_method(),
}

const keyOf = (draft: { kind: DraftKind; publicId: string }) => `${draft.kind}:${draft.publicId}`

/** Settings → Agent drafts: draft products and disabled promotions / payment methods left by chat. */
export function AgentDraftsPage() {
  const query = useQuery(rpc.admin.agent.drafts.list.queryOptions())
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canPublish = can("agent:publish")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [errors, setErrors] = useState<string[]>([])

  const items = useMemo(() => query.data?.items ?? [], [query.data])
  const selectedItems = items.filter((item) => selected.has(keyOf(item)))
  const allSelected = items.length > 0 && selectedItems.length === items.length
  const someSelected = selectedItems.length > 0 && !allSelected

  const publish = useMutation({
    mutationFn: (drafts: { kind: DraftKind; publicId: string }[]) =>
      rpc.admin.agent.drafts.publish({ items: drafts }),
    onSuccess: (result) => {
      const failed = result.items.filter((item) => !item.ok)
      setErrors(
        failed.map((item: PublishResult) => `${kindAndId(item)}: ${item.error ?? "failed"}`),
      )
      const okCount = result.items.length - failed.length
      if (okCount > 0) toast.success(m.drafts_published({ count: okCount }))
      for (const item of failed) toast.error(`${kindAndId(item)}: ${item.error ?? "failed"}`)
      setSelected(new Set())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.agent.drafts.list.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function toggle(key: string) {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(items.map(keyOf)))
  }

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-32" />

  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.agent_drafts()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.products_promotions_and_payment_methods_the_chat_agent()}
        </Text>
      </div>
      {errors.length > 0 ? (
        <Alert variant="error" role="alert">
          <ul className="flex flex-col gap-1">
            {errors.map((message) => (
              <li key={message}>
                <Text size="small">{message}</Text>
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <Text size="small" className="text-muted-foreground">
          {m.selected({ count: selectedItems.length })}
        </Text>
        <Button
          type="button"
          size="small"
          isLoading={publish.isPending}
          disabled={!canPublish || selectedItems.length === 0}
          onClick={() =>
            publish.mutate(selectedItems.map(({ kind, publicId }) => ({ kind, publicId })))
          }
        >
          {m.publish_selected()}
        </Button>
      </div>
      {items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_drafts_waiting_for_review_products_and_promotions()}
        </Text>
      ) : (
        <div className="overflow-x-auto squircle rounded-(--radius-card) bg-card shadow-(--elevation-card)">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell className="w-10">
                  <Checkbox
                    aria-label={m.select_all_drafts()}
                    checked={allSelected}
                    indeterminate={someSelected}
                    onCheckedChange={toggleAll}
                  />
                </TableHeaderCell>
                <TableHeaderCell>{m.kind()}</TableHeaderCell>
                <TableHeaderCell>{m.name()}</TableHeaderCell>
                <TableHeaderCell>{m.session()}</TableHeaderCell>
                <TableHeaderCell>{m.created()}</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => {
                const key = keyOf(item)
                return (
                  <TableRow key={key}>
                    <TableCell>
                      <Checkbox
                        aria-label={m.select({ name: item.name })}
                        checked={selected.has(key)}
                        onCheckedChange={() => toggle(key)}
                      />
                    </TableCell>
                    <TableCell>{KIND_LABEL[item.kind]}</TableCell>
                    <TableCell>
                      <RecordLink draft={item} />
                    </TableCell>
                    <TableCell>
                      <Link
                        to="/s/$sessionId"
                        params={{ sessionId: item.sessionId }}
                        className="hover:underline"
                      >
                        {item.sessionId}
                      </Link>
                    </TableCell>
                    <TableCell>{formatDate(item.createdAt)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <RecoverableDraftsTable />
    </Container>
  )
}

function kindAndId(item: { kind: DraftKind; publicId: string }): string {
  return `${KIND_LABEL[item.kind]} ${item.publicId}`
}

function RecordLink({ draft }: { draft: Draft }) {
  if (draft.kind === "product") {
    return (
      <Link
        to="/products/$productId"
        params={{ productId: draft.publicId }}
        className="text-fg hover:underline"
      >
        {draft.name}
      </Link>
    )
  }
  if (draft.kind === "promotion") {
    return (
      <Link
        to="/promotions/$promotionId"
        params={{ promotionId: draft.publicId }}
        className="text-fg hover:underline"
      >
        {draft.name}
      </Link>
    )
  }
  return (
    <Link
      to="/settings/payments/$paymentMethodCode"
      params={{ paymentMethodCode: draft.publicId }}
      className="text-fg hover:underline"
    >
      {draft.name}
    </Link>
  )
}
