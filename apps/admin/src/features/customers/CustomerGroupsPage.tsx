import {
  Alert,
  Badge,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Heading,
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

type Group = {
  id: string
  name: string
  description: string | null
  affectsCommerce: boolean
  memberCount: number
  createdAt: number
  updatedAt: number
}

/** Customers → Groups: create, rename and delete manual groups and manage their members. */
export function CustomerGroupsPage() {
  const { can } = usePermissions()
  const canWrite = can("customers:write")
  const queryClient = useQueryClient()
  const [name, setName] = useState("")
  const [affectsCommerce, setAffectsCommerce] = useState(false)
  const [renaming, setRenaming] = useState<Group | null>(null)
  const [renameTo, setRenameTo] = useState("")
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
  const rename = useMutation({
    mutationFn: (group: Group) =>
      rpc.admin.customers.groups.rename({ id: group.id, name: renameTo }),
    onSuccess: () => {
      toast.success("Group renamed")
      setRenaming(null)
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
    <div className="flex flex-col gap-4">
      <Heading level="h2">Customer groups</Heading>
      {canWrite ? (
        <div className="flex flex-wrap items-end gap-3 rounded-lg bg-card p-4 shadow-elevation-card-rest">
          <div className="flex min-w-60 flex-1 flex-col gap-1">
            <Label htmlFor="group-name">New group</Label>
            <Input
              id="group-name"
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
              className="flex flex-wrap items-center gap-3 rounded-lg bg-card p-4 shadow-elevation-card-rest"
            >
              <div className="flex min-w-48 flex-1 flex-col">
                <div className="flex items-center gap-2">
                  <Text weight="plus">{group.name}</Text>
                  {group.affectsCommerce ? <Badge size="2xsmall">Commerce</Badge> : null}
                </div>
                <Text size="small" className="text-muted-foreground">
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
                    onClick={() => {
                      setRenaming(group)
                      setRenameTo(group.name)
                    }}
                  >
                    Rename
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

      <FocusModal open={renaming !== null} onOpenChange={(open) => !open && setRenaming(null)}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Rename group</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <div className="flex flex-col gap-1">
              <Label htmlFor="group-rename">Name</Label>
              <Input
                id="group-rename"
                value={renameTo}
                onChange={(event) => setRenameTo(event.target.value)}
              />
            </div>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={rename.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              isLoading={rename.isPending}
              disabled={renameTo.trim().length === 0}
              onClick={() => renaming && rename.mutate(renaming)}
            >
              Save
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>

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
    </div>
  )
}
