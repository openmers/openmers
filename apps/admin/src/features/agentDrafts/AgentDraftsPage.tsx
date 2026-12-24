import {
  Alert,
  Button,
  Checkbox,
  Container,
  Heading,
  Skeleton,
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
  product: "Product",
  promotion: "Promotion",
  paymentMethod: "Payment method",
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
      if (okCount > 0) toast.success(`${okCount} draft${okCount === 1 ? "" : "s"} published`)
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
  if (!query.data) return <Skeleton className="h-32 w-full" />

  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h2">Agent drafts</Heading>
        <Text size="small" className="text-muted-foreground">
          Products, promotions and payment methods the chat agent created as drafts or disabled.
          Publishing is a human decision.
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
          {selectedItems.length} selected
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
          Publish selected
        </Button>
      </div>
      {items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No drafts waiting for review. Products and promotions created by the agent appear here
          until you publish them.
        </Text>
      ) : (
        <div className="overflow-x-auto squircle rounded-(--radius-card) bg-card shadow-(--elevation-card)">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell className="w-10">
                  <Checkbox
                    aria-label="Select all drafts"
                    checked={allSelected}
                    indeterminate={someSelected}
                    onCheckedChange={toggleAll}
                  />
                </TableHeaderCell>
                <TableHeaderCell>Kind</TableHeaderCell>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>Session</TableHeaderCell>
                <TableHeaderCell>Created</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => {
                const key = keyOf(item)
                return (
                  <TableRow key={key}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Select ${item.name}`}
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
