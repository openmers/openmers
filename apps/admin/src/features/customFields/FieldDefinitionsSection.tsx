import {
  Alert,
  Badge,
  Button,
  IconButton,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { ArrowDown, ArrowUp } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { FieldDefinitionDelete } from "./FieldDefinitionDelete"
import { FieldDefinitionDialog } from "./FieldDefinitionDialog"
import { type FieldDefinition, type FieldEntity, typeLabel } from "./fieldTypes"

/** The fields of one kind of record: list, order, add, edit and delete. */
export function FieldDefinitionsSection({ entity }: { entity: FieldEntity }) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const [editing, setEditing] = useState<FieldDefinition | "new" | null>(null)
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

  return (
    <>
      {query.error ? (
        <Alert variant="error" className="mx-6">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <Skeleton className="mx-6 h-24" />
      ) : fields.length === 0 ? (
        <Text size="small" className="px-6 text-muted-foreground">
          No custom fields here yet.
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Name</TableHeaderCell>
              <TableHeaderCell>Key</TableHeaderCell>
              <TableHeaderCell>Type</TableHeaderCell>
              <TableHeaderCell>In the shop</TableHeaderCell>
              <TableHeaderCell />
            </TableRow>
          </TableHeader>
          <TableBody>
            {fields.map((field, index) => (
              <TableRow key={field.id}>
                <TableCell>{field.name}</TableCell>
                <TableCell className="font-mono text-muted-foreground">{field.key}</TableCell>
                <TableCell>
                  {typeLabel[field.type]}
                  {field.list ? (
                    <Badge size="2xsmall" className="ml-2">
                      List
                    </Badge>
                  ) : null}
                </TableCell>
                <TableCell>{field.public ? "Shown" : "Hidden"}</TableCell>
                <TableCell>
                  {canWrite ? (
                    <div className="flex justify-end gap-2">
                      <IconButton
                        size="small"
                        aria-label={`Move ${field.name} up`}
                        disabled={index === 0 || order.isPending}
                        onClick={() => move(index, -1)}
                      >
                        <ArrowUp />
                      </IconButton>
                      <IconButton
                        size="small"
                        aria-label={`Move ${field.name} down`}
                        disabled={index === fields.length - 1 || order.isPending}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDown />
                      </IconButton>
                      <Button
                        size="small"
                        variant="secondary"
                        aria-label={`Edit ${field.name}`}
                        onClick={() => setEditing(field)}
                      >
                        Edit
                      </Button>
                      <FieldDefinitionDelete field={field} />
                    </div>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {canWrite ? (
        <Button
          size="small"
          variant="secondary"
          className="mx-6 self-start"
          onClick={() => setEditing("new")}
        >
          New field
        </Button>
      ) : null}
      <FieldDefinitionDialog
        entity={entity}
        field={editing === "new" ? undefined : (editing ?? undefined)}
        open={editing !== null}
        onClose={() => setEditing(null)}
      />
    </>
  )
}
