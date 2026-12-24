import {
  Alert,
  FocusModal,
  FocusModalContent,
  FocusModalTitle,
  IconButton,
  prompt,
  Skeleton,
} from "@openmers/ui"
import { X } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useRef } from "react"
import { createPortal } from "react-dom"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { PolicyForm } from "./PolicyForm"
import type { POLICIES } from "./policyRoles"

/** One written policy over the list, as its own address. */
export function PolicyDialog({ kind }: { kind: (typeof POLICIES)[number] }) {
  const navigate = useNavigate()
  const changed = useRef(false)
  const leave = () => void navigate({ to: "/settings/policies" })
  async function close() {
    const go =
      !changed.current ||
      (await prompt({
        title: "Discard your changes?",
        description: "What you changed in this policy has not been saved.",
        confirmText: "Discard",
      }))
    if (go) leave()
  }

  // Not modal: the menus and windows of the text editor open outside the dialog and must stay usable.
  return (
    <FocusModal open modal={false} onOpenChange={(open) => !open && void close()}>
      {createPortal(<div aria-hidden className="fixed inset-0 bg-bg-overlay" />, document.body)}
      <FocusModalContent
        className="max-w-2xl"
        aria-describedby={undefined}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          // The first Escape closes the editor's own menu or window.
          if (document.querySelector(".tox-menu, .tox-dialog")) event.preventDefault()
        }}
      >
        <div className="flex items-center justify-between gap-4 px-5 pt-4">
          <FocusModalTitle className="h2-core">{kind.label}</FocusModalTitle>
          <IconButton variant="transparent" aria-label="Close" onClick={close}>
            <X />
          </IconButton>
        </div>
        <PolicyLoader
          kind={kind}
          onChanged={(value) => {
            changed.current = value
          }}
          onCancel={close}
          onDone={leave}
        />
      </FocusModalContent>
    </FocusModal>
  )
}

type LoaderProps = {
  kind: (typeof POLICIES)[number]
  onChanged: (changed: boolean) => void
  onCancel: () => void
  onDone: () => void
}

function PolicyLoader({ kind, ...actions }: LoaderProps) {
  const { role } = kind
  const policies = useQuery(rpc.admin.pages.policies.list.queryOptions())
  const templates = useQuery(rpc.admin.pages.legalTemplates.queryOptions())
  const policy = policies.data?.items.find((item) => item.role === role)
  const pageId = policy?.page?.publicId
  const page = useQuery({
    ...rpc.admin.pages.get.queryOptions({ input: { publicId: pageId ?? "" } }),
    enabled: pageId !== undefined,
  })
  const error = policies.error ?? templates.error ?? page.error
  if (error) {
    return (
      <Alert variant="error" className="m-5">
        {toApiError(error).message}
      </Alert>
    )
  }
  if (!policies.data || !templates.data || (pageId && !page.data)) {
    return <Skeleton className="m-5 h-96" />
  }
  return (
    <PolicyForm
      kind={kind}
      automated={policy?.automated ?? false}
      page={(pageId && page.data) || null}
      templates={templates.data.filter((item) => item.role === role)}
      {...actions}
    />
  )
}
