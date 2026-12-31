import {
  Alert,
  Badge,
  Button,
  Input,
  Label,
  Prompt,
  PromptAction,
  PromptCancel,
  PromptContent,
  PromptDescription,
  PromptFooter,
  PromptHeader,
  PromptTitle,
  SkeletonCard,
  Switch,
  Text,
  toast,
} from "@openmers/ui"
import { Pencil, Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { CustomerGroupMembers } from "./CustomerGroupMembers"
import { CustomerManualGroupEdit } from "./CustomerManualGroupEdit"
import { GroupActions, shareOf } from "./GroupActions"

type Group = {
  id: string
  name: string
  description: string | null
  affectsCommerce: boolean
  taxExempt: boolean
  memberCount: number
  createdAt: number
  updatedAt: number
}

/** Customers → Groups: create, rename and delete manual groups and manage their members. */
export function CustomerManualGroups() {
  const { can } = usePermissions()
  const canWrite = can("customers:write")
  const queryClient = useQueryClient()
  const [name, setName] = useState("")
  const [affectsCommerce, setAffectsCommerce] = useState(false)
  const [editing, setEditing] = useState<Group | null>(null)
  const [removing, setRemoving] = useState<Group | null>(null)
  const [members, setMembers] = useState<Group | null>(null)

  const query = useQuery(rpc.admin.customers.groups.list.queryOptions())
  const invalidate = () =>
    void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.groups.list.key() })
  const create = useMutation({
    mutationFn: () => rpc.admin.customers.groups.create({ name, affectsCommerce }),
    onSuccess: () => {
      toast.success(m.group_created())
      setName("")
      setAffectsCommerce(false)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const remove = useMutation({
    mutationFn: (group: Group) => rpc.admin.customers.groups.delete({ id: group.id }),
    onSuccess: () => {
      toast.success(m.group_deleted())
      setRemoving(null)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <>
      <Text weight="plus">{m.manual_groups()}</Text>
      {canWrite ? (
        <div className="flex flex-wrap items-end gap-3 squircle rounded-(--radius-card) bg-card p-4 shadow-(--elevation-card)">
          <div className="flex min-w-60 flex-1 flex-col gap-1">
            <Label htmlFor="group-name">{m.new_group()}</Label>
            <Input
              id="group-name"
              maxLength={100}
              placeholder={m.e_g_wholesale_vip()}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id="group-commerce"
              checked={affectsCommerce}
              onCheckedChange={setAffectsCommerce}
            />
            <Label htmlFor="group-commerce">{m.affects_commerce()}</Label>
          </div>
          <Button
            type="button"
            disabled={name.trim().length === 0}
            isLoading={create.isPending}
            onClick={() => create.mutate()}
          >
            <Plus aria-hidden />
            {m.create_group()}
          </Button>
        </div>
      ) : null}
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-32" />
      ) : query.data.items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_manual_groups_yet()}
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
                  {group.affectsCommerce ? <Badge>{m.commerce()}</Badge> : null}
                  {group.taxExempt ? <Badge>{m.tax_exempt()}</Badge> : null}
                </div>
                <Text size="small" className="text-muted-foreground">
                  {m.customers_in_this_view({
                    count: group.memberCount,
                    detail: group.description ? `${group.description} · ` : "",
                  })}
                  {shareOf(group.memberCount, query.data.total)}
                </Text>
              </div>
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => setMembers(group)}
              >
                {m.members()}
              </Button>
              <GroupActions
                id={group.id}
                name={group.name}
                kind={group.affectsCommerce ? "commerce" : "marketing"}
              />
              {canWrite ? (
                <>
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    onClick={() => setEditing(group)}
                  >
                    <Pencil aria-hidden />
                    {m.edit()}
                  </Button>
                  <Button
                    type="button"
                    size="small"
                    variant="danger"
                    onClick={() => setRemoving(group)}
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

      <CustomerManualGroupEdit
        key={editing?.id ?? "none"}
        group={editing}
        canWrite={canWrite}
        onClose={() => setEditing(null)}
      />

      <Prompt
        variant="confirmation"
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
      >
        <PromptContent>
          <PromptHeader>
            <PromptTitle>{m.delete_group()}</PromptTitle>
            <PromptDescription>
              {m.delete_promotions_price_lists_or_tax_rates_that({ name: removing?.name ?? "" })}
            </PromptDescription>
          </PromptHeader>
          <PromptFooter>
            <PromptCancel disabled={remove.isPending}>{m.cancel()}</PromptCancel>
            <PromptAction
              disabled={remove.isPending}
              onClick={() => removing && remove.mutate(removing)}
            >
              {m.delete()}
            </PromptAction>
          </PromptFooter>
        </PromptContent>
      </Prompt>

      <CustomerGroupMembers
        group={members}
        open={members !== null}
        canWrite={canWrite}
        onClose={() => setMembers(null)}
      />
    </>
  )
}
