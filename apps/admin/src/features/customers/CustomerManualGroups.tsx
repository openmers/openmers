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
  Skeleton,
  Switch,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { CustomerGroupMembers } from "./CustomerGroupMembers"
import { CustomerManualGroupEdit } from "./CustomerManualGroupEdit"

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
      toast.success("Group created")
      setName("")
      setAffectsCommerce(false)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const remove = useMutation({
    mutationFn: (group: Group) => rpc.admin.customers.groups.delete({ id: group.id }),
    onSuccess: () => {
      toast.success("Group deleted")
      setRemoving(null)
      invalidate()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <>
      <Text weight="plus">Manual groups</Text>
      {canWrite ? (
        <div className="flex flex-wrap items-end gap-3 squircle rounded-(--radius-card) bg-card p-4 shadow-(--elevation-card)">
          <div className="flex min-w-60 flex-1 flex-col gap-1">
            <Label htmlFor="group-name">New group</Label>
            <Input
              id="group-name"
              maxLength={100}
              placeholder="e.g. Wholesale VIP"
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
            <Label htmlFor="group-commerce">Affects commerce</Label>
          </div>
          <Button
            type="button"
            disabled={name.trim().length === 0}
            isLoading={create.isPending}
            onClick={() => create.mutate()}
          >
            Create group
          </Button>
        </div>
      ) : null}
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <Skeleton className="h-32 w-full" />
      ) : query.data.items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No manual groups yet.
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
                  {group.affectsCommerce ? <Badge>Commerce</Badge> : null}
                  {group.taxExempt ? <Badge>Tax exempt</Badge> : null}
                </div>
                <Text size="small" className="text-muted-foreground">
                  {group.description ? `${group.description} · ` : ""}
                  {group.memberCount} customer{group.memberCount === 1 ? "" : "s"} in this view
                </Text>
              </div>
              <Button
                type="button"
                size="small"
                variant="secondary"
                onClick={() => setMembers(group)}
              >
                Members
              </Button>
              {canWrite ? (
                <>
                  <Button
                    type="button"
                    size="small"
                    variant="secondary"
                    onClick={() => setEditing(group)}
                  >
                    Edit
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
            <PromptTitle>Delete group</PromptTitle>
            <PromptDescription>
              Delete {removing?.name}? Promotions, price lists or tax rates that use it block the
              deletion.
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

      <CustomerGroupMembers
        group={members}
        open={members !== null}
        canWrite={canWrite}
        onClose={() => setMembers(null)}
      />
    </>
  )
}
