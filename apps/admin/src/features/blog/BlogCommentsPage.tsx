import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  StatusBadge,
  Switch,
  Text,
  toast,
} from "@openmers/ui"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { RpcError, rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"

type Status = "pending" | "approved" | "spam" | "rejected"
const STATUSES: Status[] = ["pending", "approved", "spam", "rejected"]
const statusColor: Record<Status, "green" | "red" | "orange" | "blue"> = {
  pending: "orange",
  approved: "green",
  spam: "red",
  rejected: "blue",
}

function Settings() {
  const { can } = usePermissions()
  const canRead = can("settings:read")
  const canWrite = can("settings:write")
  const query = useQuery({
    ...rpc.admin.blogComments.settings.get.queryOptions(),
    enabled: canRead,
  })
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (settings: { enabled: boolean; commentNotify: boolean }) =>
      rpc.admin.blogComments.settings.update(settings),
    onSuccess: () => {
      toast.success("Blog comments setting saved")
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.blogComments.settings.get.key(),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.blogComments.list.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (!canRead) return null
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-32 w-full" />
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Switch
          aria-label="Enable blog comments"
          checked={query.data.enabled}
          disabled={!canWrite || save.isPending}
          onCheckedChange={(enabled) => save.mutate({ ...query.data, enabled })}
        />
        <Text size="small">Enable blog comments</Text>
      </div>
      <div className="flex items-center gap-2">
        <Switch
          aria-label="Email me about new comments"
          checked={query.data.commentNotify}
          disabled={!canWrite || save.isPending}
          onCheckedChange={(commentNotify) => save.mutate({ ...query.data, commentNotify })}
        />
        <Text size="small">Email me about new comments</Text>
      </div>
      <Text size="small" className="text-muted-foreground">
        Shows the comment form and approved comments on blog posts of the active channel.
      </Text>
    </Container>
  )
}

function Moderation() {
  const { can } = usePermissions()
  const canModerate = can("pages:write")
  const [status, setStatus] = useState<Status>("pending")
  const [q, setQ] = useState("")
  const queryClient = useQueryClient()
  const query = useQuery({
    ...rpc.admin.blogComments.list.queryOptions({
      input: { status, limit: 50, q: q.trim() || undefined },
    }),
    placeholderData: keepPreviousData,
  })
  const settings = useQuery({
    ...rpc.admin.blogComments.settings.get.queryOptions(),
    enabled: can("settings:read"),
  })
  // Without the right to read the setting, the refused list tells.
  const off =
    settings.data?.enabled === false ||
    (query.error instanceof RpcError && query.error.code === "APP_DISABLED")
  const moderate = useMutation({
    mutationFn: (input: { id: string; status: Status }) => rpc.admin.blogComments.moderate(input),
    onSuccess: () => {
      toast.success("Comment updated")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.blogComments.list.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Heading level="h3" className="mr-auto">
          Comments
        </Heading>
        <Select size="small" value={status} onValueChange={(v) => setStatus(v as Status)}>
          <SelectTrigger aria-label="Status filter" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {value[0]?.toUpperCase() + value.slice(1)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Input
        type="search"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder="Search by name, email or comment"
        aria-label="Search blog comments"
        className="max-w-sm"
      />
      {off ? (
        <Alert variant="info">Blog comments are turned off. Turn them on above to moderate.</Alert>
      ) : query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : query.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <div className="flex flex-col gap-2">
          {(query.data?.items ?? []).map((comment) => (
            <div
              key={comment.id}
              className="flex flex-col gap-2 rounded-lg border border-border p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Text size="small" className="font-medium">
                  {comment.authorName}
                </Text>
                {comment.authorEmail ? (
                  <Text size="small" className="text-muted-foreground">
                    {comment.authorEmail}
                  </Text>
                ) : null}
                <Text size="small" className="text-muted-foreground">
                  <Link
                    to="/blog/$postId"
                    params={{ postId: comment.postId }}
                    className="hover:underline"
                  >
                    {comment.postId}
                  </Link>{" "}
                  · {formatDate(comment.createdAt)}
                </Text>
                <StatusBadge color={statusColor[comment.status as Status]}>
                  {comment.status}
                </StatusBadge>
              </div>
              <Text size="small">{comment.body}</Text>
              {canModerate ? (
                <div className="flex flex-wrap gap-2">
                  {(["approved", "spam", "rejected"] as Status[])
                    .filter((next) => next !== comment.status)
                    .map((next) => (
                      <Button
                        key={next}
                        type="button"
                        size="small"
                        variant={next === "approved" ? "secondary" : "danger"}
                        isLoading={moderate.isPending && moderate.variables?.id === comment.id}
                        onClick={() => moderate.mutate({ id: comment.id, status: next })}
                      >
                        {next === "approved" ? "Approve" : next === "spam" ? "Spam" : "Reject"}
                      </Button>
                    ))}
                </div>
              ) : null}
            </div>
          ))}
          {query.data && query.data.items.length === 0 ? (
            <Text size="small" className="text-muted-foreground">
              No {status} comments.
            </Text>
          ) : null}
        </div>
      )}
    </div>
  )
}

/** Blog comments moderation and channel toggle. */
export function BlogCommentsPage() {
  return (
    <div className="flex flex-col gap-4">
      <Heading level="h2">Blog comments</Heading>
      <Settings />
      <Moderation />
    </div>
  )
}
