import {
  Alert,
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
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { rpc } from "../../lib/api"
import { formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { AddLinePicker } from "./AddLinePicker"
import {
  type AmendEdit,
  type AmendmentAddition,
  type AmendmentPreview,
  blockerText,
  buildEdits,
  changedLines,
  editSignature,
  normalizeQuantity,
  serverMessage,
} from "./amendment"
import { EditLineRow } from "./EditLineRow"

type EditableLine = {
  id: string
  name: string
  sku: string | null
  quantity: number
}

type EditableOrder = {
  id: string
  state: string
  fulfillmentStatus: string
  currency: string
  lines: EditableLine[]
}
type StoredPreview = { data: AmendmentPreview; signature: string }

/**
 * Item amendment for a `placed` order: change quantities or remove lines, preview the diff and
 * blockers, then apply the previewed version. Needs `orders:write`; the API enforces it.
 */
export function EditItemsPanel({ order }: { order: EditableOrder }) {
  const { can } = usePermissions()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [removed, setRemoved] = useState<Record<string, boolean>>({})
  const [additions, setAdditions] = useState<AmendmentAddition[]>([])
  const [preview, setPreview] = useState<StoredPreview | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [applyError, setApplyError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setQuantities(Object.fromEntries(order.lines.map((line) => [line.id, line.quantity])))
    setRemoved({})
    setAdditions([])
    setPreview(null)
    setPreviewError(null)
    setApplyError(null)
  }, [open, order.lines])
  const edits = buildEdits(order.lines, quantities, removed, additions)
  const signature = editSignature(edits)
  const fresh = preview && preview.signature === signature ? preview.data : null
  const stale = preview !== null && fresh === null
  const ready = fresh !== null && fresh.blockers.length === 0
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
  }

  const requestPreview = useMutation({
    mutationFn: async () => {
      const next = buildEdits(order.lines, quantities, removed, additions)
      const data = await rpc.admin.orders.amendPreview({ id: order.id, edits: next })
      return { data: data as AmendmentPreview, signature: editSignature(next) }
    },
    onSuccess: (result) => {
      setPreview(result)
      setPreviewError(null)
      setApplyError(null)
    },
    onError: (error) => {
      setPreview(null)
      setPreviewError(serverMessage(error))
    },
  })
  const apply = useMutation({
    mutationFn: (input: { edits: AmendEdit[]; version: number }) =>
      rpc.admin.orders.amend({
        id: order.id,
        edits: input.edits,
        expectedVersion: input.version,
      }),
    onSuccess: () => {
      toast.success(m.order_updated())
      setOpen(false)
      invalidate()
    },
    onError: (error) => setApplyError(serverMessage(error)),
  })

  // a delivered order is corrected with a return or a refund
  const editable = order.state === "placed" && order.fulfillmentStatus !== "delivered"
  if (!can("orders:write") || !editable) return null

  const money = (minor: number) => formatMoney(minor, order.currency)
  const changeQuantity = (line: EditableLine, value: number) => {
    setQuantities((current) => ({ ...current, [line.id]: normalizeQuantity(value) }))
    setPreviewError(null)
  }
  const toggleRemoved = (line: EditableLine) => {
    setRemoved((current) => ({ ...current, [line.id]: !current[line.id] }))
    setPreviewError(null)
  }
  const changeAdditions = (next: AmendmentAddition[]) => {
    setAdditions(next)
    setPreviewError(null)
  }
  const applyNow = () => {
    if (!fresh) return
    setApplyError(null)
    apply.mutate({ edits, version: fresh.version })
  }

  return (
    <>
      <Button type="button" size="small" variant="secondary" onClick={() => setOpen(true)}>
        {m.edit_items()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.edit_items()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            <FocusModalDescription>
              {m.change_quantities_or_remove_unshipped_lines_preview_first()}
            </FocusModalDescription>
            {order.lines.map((line) => (
              <EditLineRow
                key={line.id}
                line={line}
                quantity={quantities[line.id] ?? line.quantity}
                removed={removed[line.id] === true}
                disabled={apply.isPending}
                onQuantity={(value) => changeQuantity(line, value)}
                onToggleRemoved={() => toggleRemoved(line)}
              />
            ))}
            <AddLinePicker
              additions={additions}
              disabled={apply.isPending}
              onChange={changeAdditions}
            />

            {fresh ? (
              <div className="flex flex-col gap-2 rounded-lg border p-3">
                <Text size="small" weight="plus">
                  {m.preview()}
                </Text>
                {changedLines(fresh).length === 0 ? (
                  <Text size="small" className="text-muted-foreground">
                    {m.no_line_changes()}
                  </Text>
                ) : (
                  changedLines(fresh).map((line) => (
                    <div key={line.lineId ?? line.variantId} className="flex justify-between gap-2">
                      <Text size="small">
                        {line.name}: {line.before?.quantity ?? 0} → {line.after?.quantity ?? 0}
                      </Text>
                      <Text size="small" className="text-muted-foreground">
                        {money(line.beforeAmount?.gross ?? 0)} →{" "}
                        {money(line.afterAmount?.gross ?? 0)}
                      </Text>
                    </div>
                  ))
                )}
                <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                  <Text size="small">{m.total_before()}</Text>
                  <Text size="small" className="text-end">
                    {money(fresh.totals.before.gross)}
                  </Text>
                  <Text size="small">{m.total_after()}</Text>
                  <Text size="small" weight="plus" className="text-end">
                    {money(fresh.totals.after.gross)}
                  </Text>
                </div>
                {fresh.blockers.map((blocker) => (
                  <Hint key={JSON.stringify(blocker)} variant="error">
                    {blockerText(blocker)}
                  </Hint>
                ))}
              </div>
            ) : null}

            {stale ? <Hint>{m.inputs_changed_preview_again_before_applying()}</Hint> : null}
            {previewError ? <Alert variant="error">{previewError}</Alert> : null}
            {applyError ? <Alert variant="error">{applyError}</Alert> : null}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={apply.isPending}>
                {m.close()}
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              variant="secondary"
              isLoading={requestPreview.isPending}
              disabled={edits.length === 0 || apply.isPending}
              onClick={() => requestPreview.mutate()}
            >
              {m.preview()}
            </Button>
            <Button
              type="button"
              isLoading={apply.isPending}
              disabled={!ready || requestPreview.isPending}
              onClick={applyNow}
            >
              {m.apply()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
