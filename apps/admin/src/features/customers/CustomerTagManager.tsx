import {
  Alert,
  Badge,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Hint,
  Input,
  SkeletonCard,
  Text,
  toast,
} from "@openmers/ui"
import { Pencil, Tags } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { customerWriteMessage, toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

const listInput = {}

/** Channel-level tag manager: counts per tag plus a rename/merge confirm; writes need `customers:write`. */
export function CustomerTagManager() {
  const { can } = usePermissions()
  const canWrite = can("customers:write")
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null)

  const query = useQuery({
    ...rpc.admin.customers.tags.list.queryOptions({ input: listInput }),
    enabled: open,
  })
  const rename = useMutation({
    mutationFn: (input: { from: string; to: string }) =>
      rpc.admin.customers.tags.rename({ from: input.from, to: input.to }),
    onSuccess: (result) => {
      toast.success(
        result.changed > 0
          ? m.renamed_on_customers({ count: result.changed })
          : m.no_customers_changed(),
      )
      setRenaming(null)
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.customers.tags.list.key({ input: listInput }),
      })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.customers.list.key() })
    },
    onError: (error) => toast.error(customerWriteMessage(error)),
  })

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) setRenaming(null)
  }

  return (
    <>
      <Button type="button" size="small" variant="secondary" onClick={() => setOpen(true)}>
        <Tags aria-hidden />
        {m.manage_tags()}
      </Button>
      <FocusModal open={open} onOpenChange={onOpenChange}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.customer_tags()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              {m.renaming_a_tag_updates_every_customer_in_this()}
            </FocusModalDescription>
            {renaming ? (
              <div className="mt-4 flex flex-col gap-2">
                <Text size="small">
                  {m.rename()} <Badge>{renaming.from}</Badge> {m.to_2()}
                </Text>
                <Input
                  aria-label={m.new_tag_name()}
                  maxLength={40}
                  placeholder={m.e_g_vip()}
                  value={renaming.to}
                  onChange={(event) => setRenaming({ ...renaming, to: event.target.value })}
                />
                <Hint>{m.customers_at_the_30_tag_limit_without_the()}</Hint>
              </div>
            ) : query.error ? (
              <Alert variant="error" className="mt-4">
                {toApiError(query.error).message}
              </Alert>
            ) : !query.data ? (
              <SkeletonCard className="mt-4 h-24" />
            ) : query.data.items.length === 0 ? (
              <Text size="small" className="mt-4 text-muted-foreground">
                {m.no_tags_yet()}
              </Text>
            ) : (
              <div className="mt-4 flex flex-col gap-2">
                {query.data.items.map((item) => (
                  <div key={item.tag} className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Badge>{item.tag}</Badge>
                      <Text size="small" className="text-muted-foreground">
                        {m.customers_2({ count: item.customerCount })}
                      </Text>
                    </div>
                    {canWrite ? (
                      <Button
                        type="button"
                        size="small"
                        variant="secondary"
                        aria-label={m.rename_or_merge({ tag: item.tag })}
                        onClick={() => setRenaming({ from: item.tag, to: "" })}
                      >
                        <Pencil aria-hidden />
                        {m.rename()}
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </FocusModalBody>
          <FocusModalFooter>
            {renaming ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={rename.isPending}
                  onClick={() => setRenaming(null)}
                >
                  {m.cancel()}
                </Button>
                <Button
                  type="button"
                  isLoading={rename.isPending}
                  disabled={renaming.to.trim().length === 0}
                  onClick={() => rename.mutate(renaming)}
                >
                  <Pencil aria-hidden />
                  {m.rename_tag()}
                </Button>
              </>
            ) : (
              <FocusModalClose asChild>
                <Button type="button" variant="secondary">
                  {m.close()}
                </Button>
              </FocusModalClose>
            )}
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
