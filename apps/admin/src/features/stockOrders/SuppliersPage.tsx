import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  prompt,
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
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { type Supplier, SupplierForm } from "./SupplierForm"

/** Who the shop buys from. */
export function SuppliersPage() {
  const { can } = usePermissions()
  const canWrite = can("stock:write")
  const queryClient = useQueryClient()
  const [q, setQ] = useState("")
  const [editing, setEditing] = useState<Supplier | null | undefined>(undefined)
  const query = useQuery({
    ...rpc.admin.suppliers.list.queryOptions({ input: { limit: 100, q: q.trim() || undefined } }),
    placeholderData: keepPreviousData,
  })
  const remove = useMutation({
    mutationFn: ({ id, version }: Supplier) => rpc.admin.suppliers.delete({ id, version }),
    onSuccess: () => {
      toast.success("Supplier deleted")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.suppliers.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  if (editing !== undefined) {
    return <SupplierForm supplier={editing} onClose={() => setEditing(undefined)} />
  }

  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level="h2">Suppliers</Heading>
        {canWrite ? (
          <Button size="small" variant="secondary" onClick={() => setEditing(null)}>
            New supplier
          </Button>
        ) : null}
      </div>
      <Input
        type="search"
        maxLength={100}
        className="max-w-sm"
        value={q}
        placeholder="Search by name"
        aria-label="Search suppliers"
        onChange={(event) => setQ(event.target.value)}
      />
      {query.error ? <Alert variant="error">{toApiError(query.error).message}</Alert> : null}
      {query.isPending ? (
        <Skeleton className="h-24" />
      ) : query.data?.items.length === 0 ? (
        <Text className="text-muted-foreground">No suppliers.</Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Name</TableHeaderCell>
              <TableHeaderCell>Contact</TableHeaderCell>
              <TableHeaderCell>E-mail</TableHeaderCell>
              <TableHeaderCell>Phone</TableHeaderCell>
              {canWrite ? <TableHeaderCell /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data?.items.map((item) => (
              <TableRow key={item.id}>
                <TableCell>{item.name}</TableCell>
                <TableCell>{item.contactName ?? "—"}</TableCell>
                <TableCell>{item.email ?? "—"}</TableCell>
                <TableCell>{item.phone ?? "—"}</TableCell>
                {canWrite ? (
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <Button size="small" variant="secondary" onClick={() => setEditing(item)}>
                        Edit
                      </Button>
                      <Button
                        size="small"
                        variant="danger"
                        disabled={remove.isPending}
                        onClick={async () => {
                          const ok = await prompt({
                            title: `Delete ${item.name}?`,
                            description: "Past purchase orders keep the name.",
                            confirmText: "Delete",
                          })
                          if (ok) remove.mutate(item)
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Container>
  )
}
