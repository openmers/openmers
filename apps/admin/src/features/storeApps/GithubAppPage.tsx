import { Alert, Hint, Input, Label } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { SettingsForm } from "../../components/SettingsForm"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { githubErrorMessage } from "./githubError"

/** Opens a draft with the files of a public repository; nothing goes live by it. */
export function GithubAppPage() {
  const { canGlobal } = usePermissions()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [address, setAddress] = useState("")
  const [key, setKey] = useState("")
  const open = useMutation({
    mutationFn: () =>
      rpc.admin.storeApps.drafts.fromGithub({
        address: address.trim(),
        key: key.trim() || undefined,
      }),
    onSuccess: ({ id }) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.storeApps.key() })
      void navigate({
        to: "/settings/apps/drafts/$draftId",
        params: { draftId: id },
        ignoreBlocker: true,
      })
    },
  })
  return (
    <SettingsForm
      title={m.add_from_github()}
      hint={m.add_from_github_hint()}
      closeTo="/settings/apps"
      canSave={canGlobal("apps:write")}
      dirty={address.trim() !== ""}
      isPending={open.isPending}
      onSave={() => open.mutate()}
      saveLabel={m.open_as_draft()}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor="github-address">{m.repository_address()}</Label>
        <Input
          id="github-address"
          dir="ltr"
          maxLength={300}
          placeholder="https://github.com/owner/app"
          value={address}
          aria-describedby="github-address-hint"
          onChange={(event) => setAddress(event.target.value)}
        />
        <Hint id="github-address-hint">{m.repository_address_hint()}</Hint>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="github-key">{m.app_key_optional()}</Label>
        <Input
          id="github-key"
          dir="ltr"
          maxLength={40}
          value={key}
          aria-describedby="github-key-hint"
          onChange={(event) => setKey(event.target.value)}
        />
        <Hint id="github-key-hint">{m.app_key_hint()}</Hint>
      </div>
      {open.error ? <Alert variant="error">{githubErrorMessage(open.error)}</Alert> : null}
    </SettingsForm>
  )
}
