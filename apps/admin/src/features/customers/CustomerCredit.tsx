import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate, formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { toMinorUnits } from "../prices/money"

/** Signed major-unit text → minor units; rejects excess decimals via `toMinorUnits`. */
export function parseSignedMinorUnits(value: string, currency: string): number {
  const text = value.trim()
  if (text.startsWith("-")) {
    const minor = toMinorUnits(text.slice(1), currency)
    return minor === null ? Number.NaN : -minor
  }
  return toMinorUnits(text, currency) ?? Number.NaN
}

/** Store credit balance, append-only ledger and manual adjustment form. */
export function CustomerCredit({
  customerId,
  readOnly = false,
}: {
  customerId: string
  readOnly?: boolean
}) {
  const { can } = usePermissions()
  const canWrite = can("customers:write") && !readOnly
  const queryClient = useQueryClient()
  const [amount, setAmount] = useState("")
  const [reason, setReason] = useState("")

  const query = useQuery(rpc.admin.customers.credit.get.queryOptions({ input: { customerId } }))
  const invalidate = () =>
    void queryClient.invalidateQueries({
      queryKey: rpc.admin.customers.credit.get.key({ input: { customerId } }),
    })
  const onError = (error: unknown) => toast.error(toApiError(error).message)
  const adjust = useMutation({
    mutationFn: () =>
      rpc.admin.customers.credit.adjust({
        customerId,
        amount: parseSignedMinorUnits(amount, query.data?.currency ?? "USD"),
        reason,
      }),
    onSuccess: () => {
      setAmount("")
      setReason("")
      invalidate()
    },
    onError,
  })

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-24 w-full" />
  const { balance, currency, entries } = query.data
  const minorAmount = parseSignedMinorUnits(amount, currency)
  const amountTrimmed = amount.trim()
  const amountError =
    amountTrimmed === ""
      ? null
      : !Number.isSafeInteger(minorAmount)
        ? "Enter a valid number, e.g. 12.50 or -5."
        : minorAmount === 0
          ? "Amount cannot be zero."
          : null
  const valid = Number.isSafeInteger(minorAmount) && minorAmount !== 0 && reason.trim() !== ""

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h3">Store credit</Heading>
      <Text size="small">
        Balance: <span className="tabular-nums">{formatMoney(balance, currency)}</span>
      </Text>
      {entries.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          No store credit entries yet.
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Date</TableHeaderCell>
              <TableHeaderCell className="text-right">Amount</TableHeaderCell>
              <TableHeaderCell>Reason</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell>{formatDate(entry.createdAt)}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMoney(entry.amount, entry.currency)}
                </TableCell>
                <TableCell>{entry.reason}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {canWrite ? (
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="store-credit-amount">Amount (negative to deduct)</Label>
            <Input
              id="store-credit-amount"
              type="number"
              step="any"
              placeholder="e.g. 12.50 or -5"
              value={amount}
              aria-invalid={amountError ? true : undefined}
              aria-describedby={amountError ? "store-credit-amount-error" : undefined}
              onChange={(event) => setAmount(event.target.value)}
            />
            {amountError ? (
              <Hint id="store-credit-amount-error" variant="error">
                {amountError}
              </Hint>
            ) : null}
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="store-credit-reason">Reason</Label>
            <Input
              id="store-credit-reason"
              placeholder="e.g. goodwill credit"
              maxLength={200}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
          <Button
            type="button"
            size="small"
            disabled={adjust.isPending || !valid}
            onClick={() => adjust.mutate()}
          >
            Adjust
          </Button>
        </div>
      ) : null}
    </Container>
  )
}
