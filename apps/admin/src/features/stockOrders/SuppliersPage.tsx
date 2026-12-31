import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  prompt,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { Pencil, Plus, Trash2 } from "@openmers/ui/icons"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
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
      toast.success(m.supplier_deleted())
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
        <Heading level="h2">{m.suppliers()}</Heading>
        {canWrite ? (
          <Button size="small" variant="secondary" onClick={() => setEditing(null)}>
            <Plus aria-hidden />
            {m.new_supplier()}
          </Button>
        ) : null}
      </div>
      <Input
        type="search"
        maxLength={100}
        className="max-w-sm"
        value={q}
        placeholder={m.search_by_name()}
        aria-label={m.search_suppliers()}
        onChange={(event) => setQ(event.target.value)}
      />
      {query.error ? <Alert variant="error">{toApiError(query.error).message}</Alert> : null}
      {query.isPending ? (
        <SkeletonCard className="h-24" />
      ) : query.data?.items.length === 0 ? (
        <Text className="text-muted-foreground">{m.no_suppliers()}</Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.name()}</TableHeaderCell>
              <TableHeaderCell>{m.contact()}</TableHeaderCell>
              <TableHeaderCell>{m.e_mail()}</TableHeaderCell>
              <TableHeaderCell>{m.phone()}</TableHeaderCell>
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
                        <Pencil aria-hidden />
                        {m.edit()}
                      </Button>
                      <Button
                        size="small"
                        variant="danger"
                        disabled={remove.isPending}
                        onClick={async () => {
                          const ok = await prompt({
                            title: m.delete_4({ name: item.name }),
                            description: m.past_purchase_orders_keep_the_name(),
                            confirmText: m.delete(),
                          })
                          if (ok) remove.mutate(item)
                        }}
                      >
                        <Trash2 aria-hidden />
                        {m.delete()}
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
