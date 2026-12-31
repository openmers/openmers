import {
  Alert,
  Button,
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
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

type RecoverableKind = "product" | "page" | "post" | "collection" | "variant"
type RecoverableDraft = {
  kind: RecoverableKind
  publicId: string
  name: string
  sessionId: string
  createdAt: number
  undoneAt: number
  productPublicId?: string
}
type RecoverResult = { kind: string; publicId: string; ok: boolean; error?: string }

const KIND_LABEL: Record<string, string> = {
  product: m.product(),
  promotion: m.promotion(),
  paymentMethod: m.payment_method(),
  page: m.page(),
  post: m.post(),
  collection: m.collection(),
  variant: m.variant(),
}

const RECOVER_PERMISSION: Record<RecoverableKind, string> = {
  product: "products:write",
  variant: "products:write",
  collection: "products:write",
  page: "pages:write",
  post: "pages:write",
}

/** Settings → Agent drafts: undone drafts still soft-deleted inside the 7-day recovery window. */
export function RecoverableDraftsTable() {
  const query = useQuery(rpc.admin.agent.drafts.recoverable.queryOptions())
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const recover = useMutation({
    mutationFn: (item: { kind: RecoverableKind; publicId: string }) =>
      rpc.admin.agent.drafts.recover({ kind: item.kind, publicId: item.publicId }),
    onSuccess: (result: RecoverResult) => {
      if (result.ok) toast.success(m.recovered({ label: KIND_LABEL[result.kind] ?? result.kind }))
      else
        toast.error(
          `${KIND_LABEL[result.kind]} ${result.publicId}: ${result.error ?? m.could_not_recover()}`,
        )
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.agent.drafts.recoverable.key(),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.agent.drafts.list.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-32" />
  const items = query.data.items

  return (
    <>
      <div className="flex flex-col gap-1">
        <Heading level="h3">{m.recently_undone_7_days()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.drafts_removed_by_a_checkpoint_undo_that_still()}
        </Text>
      </div>
      {items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_undone_drafts_in_the_last_7_days()}
        </Text>
      ) : (
        <div className="overflow-x-auto squircle rounded-(--radius-card) bg-card shadow-(--elevation-card)">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>{m.kind()}</TableHeaderCell>
                <TableHeaderCell>{m.name()}</TableHeaderCell>
                <TableHeaderCell>{m.session()}</TableHeaderCell>
                <TableHeaderCell>{m.undone()}</TableHeaderCell>
                <TableHeaderCell />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={`${item.kind}:${item.publicId}:${item.undoneAt}`}>
                  <TableCell>{KIND_LABEL[item.kind]}</TableCell>
                  <TableCell>
                    <RecoverableLink draft={item} />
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
                  <TableCell>{formatDate(item.undoneAt)}</TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      size="small"
                      isLoading={recover.isPending}
                      disabled={!can(RECOVER_PERMISSION[item.kind])}
                      onClick={() => recover.mutate(item)}
                    >
                      {m.recover()}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  )
}

function RecoverableLink({ draft }: { draft: RecoverableDraft }) {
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
  if (draft.kind === "page") {
    return (
      <Link
        to="/pages/$pageId"
        params={{ pageId: draft.publicId }}
        className="text-fg hover:underline"
      >
        {draft.name}
      </Link>
    )
  }
  if (draft.kind === "collection") {
    return (
      <Link
        to="/collections/$collectionId"
        params={{ collectionId: draft.publicId }}
        className="text-fg hover:underline"
      >
        {draft.name}
      </Link>
    )
  }
  if (draft.kind === "post") {
    return (
      <Link
        to="/blog/$postId"
        params={{ postId: draft.publicId }}
        className="text-fg hover:underline"
      >
        {draft.name}
      </Link>
    )
  }
  if (draft.kind === "variant" && draft.productPublicId) {
    return (
      <Link
        to="/products/$productId"
        params={{ productId: draft.productPublicId }}
        className="text-fg hover:underline"
      >
        {draft.name}
      </Link>
    )
  }
  return <span>{draft.name}</span>
}
