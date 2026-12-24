import {
  Button,
  Checkbox,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Text,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** `quantity`: delivered units not on a return yet. */
type Line = { id: string; name: string; quantity: number }
type Kind = "withdrawal" | "other"

/** Valid return quantity for one line, or null when empty/zero/over-ordered. */
export function returnQuantity(value: number | undefined, ordered: number): number | null {
  if (value === undefined) return 1
  return Number.isInteger(value) && value >= 1 && value <= ordered ? value : null
}

/** Admin-initiated return: pick lines and quantities, choose the kind, then create it. */
export function StartReturnDialog({
  open,
  onOpenChange,
  orderId,
  lines,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  orderId: string
  lines: Line[]
  onCreated: () => void
}) {
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [qty, setQty] = useState<Record<string, number>>({})
  const [restock, setRestock] = useState<Record<string, boolean>>({})
  const [kind, setKind] = useState<Kind>("withdrawal")
  const [reason, setReason] = useState("")
  const [autoApprove, setAutoApprove] = useState(false)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    if (!open) return
    setPicked({})
    setQty(Object.fromEntries(lines.map((line) => [line.id, 1])))
    setRestock({})
    setKind("withdrawal")
    setReason("")
    setAutoApprove(false)
    setTouched(false)
  }, [open, lines])

  const create = useMutation({
    mutationFn: () => {
      const selected = lines
        .filter((line) => picked[line.id])
        .map((line) => {
          const quantity = returnQuantity(qty[line.id], line.quantity)
          if (quantity === null) throw new Error("Invalid quantity")
          return {
            orderLineId: line.id,
            quantity,
            // Left untouched, the server decides (custom or digital goods never restock).
            restockable: restock[line.id],
          }
        })
      return rpc.admin.returns.create({
        orderId,
        lines: selected,
        kind,
        reason: reason.trim() || undefined,
        autoApprove: autoApprove || undefined,
      })
    },
    onSuccess: () => {
      toast.success(m.return_started())
      onOpenChange(false)
      onCreated()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const selectedCount = lines.filter((line) => picked[line.id]).length
  const hasInvalidQty = lines.some(
    (line) => picked[line.id] && returnQuantity(qty[line.id], line.quantity) === null,
  )

  return (
    <FocusModal open={open} onOpenChange={onOpenChange}>
      <FocusModalContent>
        <FocusModalHeader>
          <FocusModalTitle>{m.start_return()}</FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody>
          <div className="flex flex-col gap-3">
            <Text size="small" className="text-muted-foreground">
              {m.pick_the_order_lines_the_customer_sends_back()}
            </Text>
            {lines.map((line) => (
              <div key={line.id} className="flex flex-col gap-2 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      aria-label={m.return({ name: line.name })}
                      checked={picked[line.id] ?? false}
                      onCheckedChange={(checked) => {
                        setPicked((current) => ({ ...current, [line.id]: checked }))
                        setTouched(true)
                      }}
                    />
                    <Text size="small">{line.name}</Text>
                  </div>
                  <Text size="small" className="text-muted-foreground">
                    {m.delivered_2({ quantity: line.quantity })}
                  </Text>
                </div>
                {picked[line.id] ? (
                  <div className="flex items-end gap-3">
                    <div className="flex w-24 flex-col gap-1">
                      <Label htmlFor={`return-qty-${line.id}`}>{m.quantity()}</Label>
                      <Input
                        id={`return-qty-${line.id}`}
                        aria-label={m.quantity_for({ name: line.name })}
                        type="number"
                        min={1}
                        max={line.quantity}
                        value={qty[line.id] ?? 1}
                        aria-invalid={
                          returnQuantity(qty[line.id], line.quantity) === null ? true : undefined
                        }
                        onChange={(event) =>
                          setQty((current) => ({
                            ...current,
                            [line.id]: Number(event.target.value),
                          }))
                        }
                      />
                      {returnQuantity(qty[line.id], line.quantity) === null ? (
                        <Hint variant="error" role="alert">
                          {m.enter_a_quantity_between_1_and({ quantity: line.quantity })}
                        </Hint>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2 pb-2">
                      <Switch
                        aria-label={m.restock_2({ name: line.name })}
                        checked={restock[line.id] ?? true}
                        onCheckedChange={(checked) =>
                          setRestock((current) => ({ ...current, [line.id]: checked }))
                        }
                      />
                      <Text size="small">{m.restock_3()}</Text>
                    </div>
                  </div>
                ) : null}
              </div>
            ))}
            <div className="flex flex-col gap-1">
              <Label id="return-kind-label">{m.kind()}</Label>
              <Select value={kind} onValueChange={(value) => setKind(value as Kind)}>
                <SelectTrigger aria-labelledby="return-kind-label">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="withdrawal">{m.withdrawal()}</SelectItem>
                  <SelectItem value="other">{m.other()}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="return-reason">{m.reason()}</Label>
              <Textarea
                id="return-reason"
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                aria-label={m.approve_immediately()}
                checked={autoApprove}
                onCheckedChange={setAutoApprove}
              />
              <Text size="small">{m.approve_immediately()}</Text>
            </div>
            {touched && selectedCount === 0 ? (
              <Hint variant="error" role="alert">
                {m.select_at_least_one_line()}
              </Hint>
            ) : null}
          </div>
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={create.isPending}>
              {m.cancel()}
            </Button>
          </FocusModalClose>
          <Button
            type="button"
            isLoading={create.isPending}
            disabled={selectedCount === 0 || hasInvalidQty}
            onClick={() => create.mutate()}
          >
            {m.create_return()}
          </Button>
        </FocusModalFooter>
      </FocusModalContent>
    </FocusModal>
  )
}
