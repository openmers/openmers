import { Badge, Button, Container, Heading, Input, Text, toast } from "@openmers/ui"
import { Plus, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"

/** Customer tags: chips with remove, plus an add field. Writes only with `customers:write`. */
export function CustomerTags({
  id,
  tags,
  readOnly = false,
}: {
  id: string
  tags: string[]
  readOnly?: boolean
}) {
  const { can } = usePermissions()
  const canWrite = can("customers:write") && !readOnly
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState("")
  const invalidate = () =>
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.customers.get.key({ input: { id } }),
    })
  const onError = (error: unknown) => toast.error(toApiError(error).message)

  const add = useMutation({
    mutationFn: () => rpc.admin.customers.tags.add({ customerId: id, tag: draft }),
    onSuccess: () => {
      setDraft("")
      invalidate()
    },
    onError,
  })
  const remove = useMutation({
    mutationFn: (tag: string) => rpc.admin.customers.tags.remove({ customerId: id, tag }),
    onSuccess: invalidate,
    onError,
  })

  return (
    <Container className="flex flex-col gap-2">
      <Heading level="h3">{m.tags()}</Heading>
      <div className="flex flex-wrap items-center gap-2">
        {tags.length === 0 ? (
          <Text size="small" className="text-muted-foreground">
            {m.no_tags_yet()}
          </Text>
        ) : null}
        {tags.map((tag) => (
          <div key={tag} className="flex items-center gap-1">
            <Badge>{tag}</Badge>
            {canWrite ? (
              <Button
                type="button"
                size="small"
                variant="secondary"
                aria-label={m.remove_tag_2({ tag })}
                disabled={remove.isPending}
                onClick={() => remove.mutate(tag)}
              >
                <Trash2 aria-hidden />
                {m.remove_2()}
              </Button>
            ) : null}
          </div>
        ))}
      </div>
      {canWrite ? (
        <div className="flex items-end gap-2">
          <Input
            aria-label={m.new_tag()}
            maxLength={40}
            placeholder={m.e_g_vip()}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button
            type="button"
            size="small"
            disabled={add.isPending || draft.trim().length === 0}
            onClick={() => add.mutate()}
          >
            <Plus aria-hidden />
            {m.add_tag()}
          </Button>
        </div>
      ) : null}
    </Container>
  )
}
