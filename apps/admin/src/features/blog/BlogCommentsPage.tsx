import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonCard,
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
import { statusLabel } from "../../lib/statusLabel"
import { lower } from "../../lib/text"
import { m } from "../../paraglide/messages.js"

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
      toast.success(m.blog_comments_setting_saved())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.blogComments.settings.get.key(),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.blogComments.list.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (!canRead) return null
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-32" />
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Switch
          id="blog-comments-on"
          checked={query.data.enabled}
          disabled={!canWrite || save.isPending}
          onCheckedChange={(enabled) => save.mutate({ ...query.data, enabled })}
        />
        <Label htmlFor="blog-comments-on">{m.enable_blog_comments()}</Label>
      </div>
      <div className="flex items-center gap-2">
        <Switch
          id="blog-comments-mail"
          checked={query.data.commentNotify}
          disabled={!canWrite || save.isPending}
          onCheckedChange={(commentNotify) => save.mutate({ ...query.data, commentNotify })}
        />
        <Label htmlFor="blog-comments-mail">{m.email_me_about_new_comments()}</Label>
      </div>
      <Text size="small" className="text-muted-foreground">
        {m.shows_the_comment_form_and_approved_comments_on()}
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
  const settings = useQuery({
    ...rpc.admin.blogComments.settings.get.queryOptions(),
    enabled: can("settings:read"),
  })
  const query = useQuery({
    ...rpc.admin.blogComments.list.queryOptions({
      input: { status, limit: 50, q: q.trim() || undefined },
    }),
    placeholderData: keepPreviousData,
    enabled: !settings.isLoading && settings.data?.enabled !== false,
  })
  // Without the right to read the setting, the refused list tells.
  const off =
    settings.data?.enabled === false ||
    (query.error instanceof RpcError && query.error.code === "APP_DISABLED")
  const moderate = useMutation({
    mutationFn: (input: { id: string; status: Status }) => rpc.admin.blogComments.moderate(input),
    onSuccess: () => {
      toast.success(m.comment_updated())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.blogComments.list.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Heading level="h3" className="me-auto">
          {m.comments()}
        </Heading>
        <Select size="small" value={status} onValueChange={(v) => setStatus(v as Status)}>
          <SelectTrigger aria-label={m.status_filter()} className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {statusLabel(value)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Input
        type="search"
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder={m.search_by_name_email_or_comment()}
        aria-label={m.search_blog_comments()}
        className="max-w-sm"
      />
      {off ? (
        <Alert variant="info">{m.blog_comments_are_turned_off_turn_them_on()}</Alert>
      ) : query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : query.isPending ? (
        <SkeletonCard className="h-24" />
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
                  {statusLabel(comment.status)}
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
                        {next === "approved"
                          ? m.approve()
                          : next === "spam"
                            ? m.spam()
                            : m.reject()}
                      </Button>
                    ))}
                </div>
              ) : null}
            </div>
          ))}
          {query.data && query.data.items.length === 0 ? (
            <Text size="small" className="text-muted-foreground">
              {m.no_comments({ status: lower(statusLabel(status)) })}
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
      <Heading level="h2">{m.blog_comments()}</Heading>
      <Settings />
      <Moderation />
    </div>
  )
}
