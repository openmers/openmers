import {
  Alert,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonCard,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { type RedirectListItem, type RedirectStatus, validateRedirect } from "./redirectsForm"

/** The list only searches by a part of the path, so its pages are read until the exact one is met. */
async function findRedirect(fromPath: string): Promise<RedirectListItem | null> {
  let cursor: string | undefined
  do {
    const page = await rpc.admin.redirects.list({ q: fromPath.slice(0, 200), limit: 100, cursor })
    const found = page.items.find((item) => item.fromPath === fromPath)
    if (found) return found
    cursor = page.nextCursor ?? undefined
  } while (cursor)
  return null
}

/** Retargets one redirect and/or changes its status code. */
export function RedirectEditPage({ from }: { from: string }) {
  const query = useQuery({
    queryKey: [...rpc.admin.redirects.key(), "one", from],
    queryFn: () => findRedirect(from),
    enabled: from !== "",
  })
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (from === "" || query.data === null) return <NotFound />
  if (!query.data) return <SkeletonCard className="h-48" />
  return <EditForm key={from} redirect={query.data} />
}

function EditForm({ redirect }: { redirect: RedirectListItem }) {
  const canWrite = usePermissions().can("settings:write")
  const navigate = useNavigate()
  const [toPath, setToPath] = useState(redirect.toPath)
  const [status, setStatus] = useState<RedirectStatus>(redirect.status)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const update = useMutation({
    mutationFn: () =>
      rpc.admin.redirects.update({
        fromPath: redirect.fromPath,
        toPath: toPath.trim(),
        status,
      }),
    onSuccess: () => {
      toast.success(m.redirect_updated())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.redirects.key() })
      void navigate({ to: "/settings/redirects", ignoreBlocker: true })
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  function submit() {
    const found = validateRedirect({ fromPath: redirect.fromPath, toPath, status })
    setError(found)
    if (!found) update.mutate()
  }

  return (
    <SettingsForm
      title={m.edit_redirect()}
      hint={redirect.fromPath}
      closeTo="/settings/redirects"
      canSave={canWrite}
      dirty={toPath !== redirect.toPath || status !== redirect.status}
      isPending={update.isPending}
      onSave={submit}
    >
      {error ? (
        <Alert id="redirect-edit-error" role="alert" variant="error">
          {error}
        </Alert>
      ) : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="redirect-edit-target">{m.target()}</Label>
        <Input
          id="redirect-edit-target"
          value={toPath}
          maxLength={500}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "redirect-edit-error" : undefined}
          onChange={(event) => setToPath(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="redirect-edit-status">{m.status_code()}</Label>
        <Select
          value={String(status)}
          onValueChange={(value) => setStatus(Number(value) as RedirectStatus)}
        >
          <SelectTrigger id="redirect-edit-status" aria-label={m.status_code()} className="w-24">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="301">301</SelectItem>
            <SelectItem value="302">302</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </SettingsForm>
  )
}
