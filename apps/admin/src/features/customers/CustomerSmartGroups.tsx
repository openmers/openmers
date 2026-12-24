import {
  Alert,
  Badge,
  Button,
  Prompt,
  PromptAction,
  PromptCancel,
  PromptContent,
  PromptDescription,
  PromptFooter,
  PromptHeader,
  PromptTitle,
  Skeleton,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { CustomerSmartGroupEditor, type SmartGroupDraft } from "./CustomerSmartGroupEditor"
import { SmartGroupMembersModal, type SmartGroupPreviewResult } from "./CustomerSmartGroupPreview"
import { buildRule, defaultRuleDraft, isEditableRule, parseRule } from "./smartGroupRule"

type SmartGroup = {
  id: string
  name: string
  description: string | null
  rule: Record<string, unknown>
  ruleVersion: number
  memberCount: number
}

/** Customers → Groups: save, edit and delete rule-based smart groups and preview their members. */
export function CustomerSmartGroups() {
  const { can } = usePermissions()
  const canWrite = can("customers:write")
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<SmartGroupDraft | null>(null)
  const [viewing, setViewing] = useState<SmartGroup | null>(null)
  const [removing, setRemoving] = useState<SmartGroup | null>(null)
  const [preview, setPreview] = useState<SmartGroupPreviewResult | null>(null)

  const query = useQuery(rpc.admin.customers.groups.smartList.queryOptions())
  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.groups.smartList.key() })
  const previewRule = useMutation({
    mutationFn: (rule: Record<string, unknown>) => rpc.admin.customers.groups.previewRule({ rule }),
    onSuccess: setPreview,
    onError: (error) => {
      setPreview(null)
      toast.error(toApiError(error).message)
    },
  })
  const save = useMutation({
    mutationFn: async (input: {
      id?: string
      name: string
      description: string | null
      rule: Record<string, unknown>
    }) => {
      if (input.id) await rpc.admin.customers.groups.smartUpdate({ ...input, id: input.id })
      else await rpc.admin.customers.groups.smartCreate(input)
      return { ok: true as const }
    },
    onSuccess: () => {
      toast.success("Smart group saved")
      setDraft(null)
      setPreview(null)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const remove = useMutation({
    mutationFn: (group: SmartGroup) => rpc.admin.customers.groups.smartDelete({ id: group.id }),
    onSuccess: () => {
      toast.success("Smart group deleted")
      setRemoving(null)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const submit = () => {
    if (!draft) return
    const name = draft.name.trim()
    if (!name) return toast.error("A name is required")
    const description = draft.description.trim() === "" ? null : draft.description.trim()
    const { rule, errors } = buildRule(draft.rule)
    if (errors.length > 0) return toast.error(errors[0] ?? "Invalid rule")
    save.mutate({ id: draft.id, name, description, rule })
  }
  const openEdit = (group: SmartGroup) => {
    if (!isEditableRule(group.rule)) {
      return toast.error("This rule is too complex for the builder; edit it through the API")
    }
    setPreview(null)
    setDraft({
      id: group.id,
      name: group.name,
      description: group.description ?? "",
      rule: parseRule(group.rule),
    })
  }
  const openView = (group: SmartGroup) => {
    setPreview(null)
    setViewing(group)
    previewRule.mutate(group.rule)
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Text weight="plus">Smart groups</Text>
        {canWrite ? (
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={() => {
              setPreview(null)
              setDraft({ name: "", description: "", rule: defaultRuleDraft() })
            }}
          >
            New smart group
          </Button>
        ) : null}
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <Skeleton className="h-32 w-full" />
      ) : query.data.items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No smart groups yet.
        </Text>
      ) : (
        <ul className="flex flex-col gap-2">
          {query.data.items.map((group) => (
            <li
              key={group.id}
              className="flex flex-wrap items-center gap-3 squircle rounded-(--radius-card) bg-card p-4 shadow-(--elevation-card)"
            >
              <div className="flex min-w-48 flex-1 flex-col">
                <div className="flex items-center gap-2">
                  <Text weight="plus">{group.name}</Text>
                  <Badge>Rule v{group.ruleVersion}</Badge>
                </div>
                {group.description ? (
                  <Text size="small" className="text-muted-foreground">
                    {group.description}
                  </Text>
                ) : null}
                <Text size="small" className="text-muted-foreground">
                  {group.memberCount} customer{group.memberCount === 1 ? "" : "s"} match in this
                  view
                </Text>
              </div>
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => openView(group)}
              >
                Members
              </Button>
              {canWrite ? (
                <>
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    onClick={() => openEdit(group)}
                  >
                    Edit rule
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="danger"
                    onClick={() => setRemoving(group)}
                  >
                    Delete
                  </Button>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <CustomerSmartGroupEditor
        draft={draft}
        onChange={setDraft}
        onClose={() => setDraft(null)}
        onSubmit={submit}
        onPreview={() => {
          if (!draft) return
          const { rule, errors } = buildRule(draft.rule)
          if (errors.length > 0) return toast.error(errors[0] ?? "Invalid rule")
          previewRule.mutate(rule)
        }}
        preview={preview}
        previewLoading={previewRule.isPending}
        saving={save.isPending}
      />

      <SmartGroupMembersModal
        title={viewing?.name ?? "Smart group"}
        open={viewing !== null}
        onClose={() => setViewing(null)}
        preview={preview}
        loading={previewRule.isPending}
      />

      <Prompt
        variant="confirmation"
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
      >
        <PromptContent>
          <PromptHeader>
            <PromptTitle>Delete smart group</PromptTitle>
            <PromptDescription>
              Delete {removing?.name}? Promotions, price lists, tax rates or access policies that
              use it block the deletion.
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={remove.isPending}>Cancel</PromptCancel>
            <PromptAction
              disabled={remove.isPending}
              onClick={() => removing && remove.mutate(removing)}
            >
              Delete
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>
    </>
  )
}
