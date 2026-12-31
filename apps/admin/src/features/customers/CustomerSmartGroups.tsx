import { Alert, Badge, Button, prompt, SkeletonCard, Text, toast } from "@openmers/ui"
import { Copy, Pencil, Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { CustomerSmartGroupEditor, type SmartGroupDraft } from "./CustomerSmartGroupEditor"
import { SmartGroupMembersModal, type SmartGroupPreviewResult } from "./CustomerSmartGroupPreview"
import { GroupActions, shareOf } from "./GroupActions"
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
      toast.success(m.smart_group_saved())
      setDraft(null)
      setPreview(null)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const remove = useMutation({
    mutationFn: (group: SmartGroup) => rpc.admin.customers.groups.smartDelete({ id: group.id }),
    onSuccess: () => {
      toast.success(m.smart_group_deleted())
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const submit = () => {
    if (!draft) return
    const name = draft.name.trim()
    if (!name) return toast.error(m.a_name_is_required())
    const description = draft.description.trim() === "" ? null : draft.description.trim()
    const { rule, errors } = buildRule(draft.rule)
    if (errors.length > 0) return toast.error(errors[0] ?? m.invalid_rule())
    save.mutate({ id: draft.id, name, description, rule })
  }
  const openEdit = (group: SmartGroup, copy = false) => {
    if (!isEditableRule(group.rule)) {
      return toast.error(m.this_rule_is_too_complex_for_the_builder())
    }
    setPreview(null)
    setDraft({
      id: copy ? undefined : group.id,
      name: copy ? m.copy_of({ name: group.name }).slice(0, 100) : group.name,
      description: group.description ?? "",
      rule: parseRule(group.rule),
    })
  }
  const askRemove = async (group: SmartGroup) => {
    const title = m.delete_smart_group()
    const description = m.delete_promotions_price_lists_tax_rates_or_access({ name: group.name })
    if (await prompt({ title, description, confirmText: m.delete() })) remove.mutate(group)
  }
  const openView = (group: SmartGroup) => {
    setPreview(null)
    setViewing(group)
    previewRule.mutate(group.rule)
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Text weight="plus">{m.smart_groups()}</Text>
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
            <Plus aria-hidden />
            {m.new_smart_group()}
          </Button>
        ) : null}
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-32" />
      ) : query.data.items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_smart_groups_yet()}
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
                  <Badge>{m.rule_v({ ruleVersion: group.ruleVersion })}</Badge>
                </div>
                {group.description ? (
                  <Text size="small" className="text-muted-foreground">
                    {group.description}
                  </Text>
                ) : null}
                <Text size="small" className="text-muted-foreground">
                  {m.customers_match_in_this_view({ count: group.memberCount })}
                  {shareOf(group.memberCount, query.data.total)}
                </Text>
              </div>
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => openView(group)}
              >
                {m.members()}
              </Button>
              <GroupActions id={group.id} name={group.name} kind="smart" />
              {canWrite ? (
                <>
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    onClick={() => openEdit(group)}
                  >
                    <Pencil aria-hidden />
                    {m.edit_rule()}
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    onClick={() => openEdit(group, true)}
                  >
                    <Copy aria-hidden />
                    {m.duplicate()}
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="danger"
                    onClick={() => void askRemove(group)}
                  >
                    <Trash2 aria-hidden />
                    {m.delete()}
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
          if (errors.length > 0) return toast.error(errors[0] ?? m.invalid_rule())
          previewRule.mutate(rule)
        }}
        preview={preview}
        previewLoading={previewRule.isPending}
        saving={save.isPending}
      />

      <SmartGroupMembersModal
        title={viewing?.name ?? m.smart_group()}
        open={viewing !== null}
        onClose={() => setViewing(null)}
        preview={preview}
        loading={previewRule.isPending}
      />
    </>
  )
}
