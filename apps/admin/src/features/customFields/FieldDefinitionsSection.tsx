import { Alert, buttonVariants, cn, IconButton, SkeletonCard, toast } from "@openmers/ui"
import { ArrowDown, ArrowUp, Columns3, Plus } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, type LinkProps } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { type FieldEntity, typeLabel } from "./fieldTypes"

/** The fields of one kind of record: a row opens the field, the arrows move it. */
export function FieldDefinitionsSection({
  entity,
  linkTo,
}: {
  entity: FieldEntity
  linkTo: (field: string) => LinkProps
}) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const query = useQuery(rpc.admin.fieldDefinitions.list.queryOptions({ input: {} }))
  const fields = query.data?.items.filter((field) => field.entity === entity) ?? []

  const order = useMutation({
    mutationFn: (ids: string[]) => rpc.admin.fieldDefinitions.order({ entity, ids }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: rpc.admin.fieldDefinitions.key() }),
    onError: (error) => toast.error(toApiError(error).message),
  })
  function move(index: number, step: 1 | -1) {
    const ids = fields.map((field) => field.id)
    const [id] = ids.splice(index, 1)
    if (id) ids.splice(index + step, 0, id)
    order.mutate(ids)
  }

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-24" />
  return (
    <>
      {fields.length === 0 ? (
        <EmptyCard icon={Columns3} title={m.no_custom_fields_here_yet()} />
      ) : (
        <LinkRows label={m.fields()}>
          {fields.map((field, index) => (
            <LinkRow
              key={field.id}
              link={linkTo(field.id)}
              title={field.name}
              hint={[
                field.key,
                typeLabel[field.type],
                ...(field.list ? [m.list()] : []),
                `${m.in_the_shop()}: ${field.public ? m.shown() : m.hidden()}`,
              ].join(" · ")}
              end={
                canWrite ? (
                  <>
                    <IconButton
                      size="small"
                      aria-label={m.move_up({ name: field.name })}
                      disabled={index === 0 || order.isPending}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={m.move_down({ name: field.name })}
                      disabled={index === fields.length - 1 || order.isPending}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown />
                    </IconButton>
                  </>
                ) : null
              }
            />
          ))}
        </LinkRows>
      )}
      {canWrite ? (
        <Link
          {...linkTo("new")}
          className={cn(
            buttonVariants({
              size: "small",
              variant: "secondary",
            }),
            "self-start",
          )}
        >
          <Plus aria-hidden />
          {m.new_field()}
        </Link>
      ) : null}
    </>
  )
}
