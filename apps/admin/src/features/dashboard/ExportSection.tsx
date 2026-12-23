import {
  Alert,
  Button,
  Container,
  DatePicker,
  fromDateValue,
  Heading,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  toDateValue,
} from "@openmers/ui"
import { useState } from "react"
import { csvExportErrorMessage, useCsvExport } from "../reports/useCsvExport"

const KINDS = [
  { value: "orders", label: "Orders" },
  { value: "order_lines", label: "Order lines" },
  { value: "customers", label: "Customers" },
  { value: "stock", label: "Stock" },
  { value: "low_stock", label: "Low stock" },
  { value: "top_customers", label: "Top customers" },
  { value: "promotions", label: "Promotions" },
] as const

type Kind = (typeof KINDS)[number]["value"]
const RANGE_KINDS: ReadonlySet<Kind> = new Set(["orders", "order_lines", "top_customers"])

/** Downloads a CSV export for the current channel; exports over the row cap queue by e-mail. */
export function ExportSection({ today }: { today: string }) {
  const [kind, setKind] = useState<Kind>("orders")
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const needsRange = RANGE_KINDS.has(kind)

  const start = useCsvExport()

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">Export data</Heading>
      <Text size="small" className="text-muted-foreground">
        Downloads as CSV; very large exports are queued and the link arrives by e-mail.
      </Text>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <Text size="small" className="text-muted-foreground">
            Data
          </Text>
          <Select value={kind} onValueChange={(value) => setKind(value as Kind)}>
            <SelectTrigger aria-label="Export data" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KINDS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {needsRange ? (
          <>
            <div className="flex flex-col gap-1">
              <Text size="small" className="text-muted-foreground">
                From
              </Text>
              <DatePicker
                aria-label="Export from day"
                value={toDateValue(from, "day")}
                onValueChange={(value) => {
                  const day = fromDateValue(value)?.slice(0, 10)
                  if (day) setFrom(day)
                }}
                size="small"
                className="w-44"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Text size="small" className="text-muted-foreground">
                To
              </Text>
              <DatePicker
                aria-label="Export to day"
                value={toDateValue(to, "day")}
                onValueChange={(value) => {
                  const day = fromDateValue(value)?.slice(0, 10)
                  if (day) setTo(day)
                }}
                size="small"
                className="w-44"
              />
            </div>
          </>
        ) : null}
        <Button
          type="button"
          size="small"
          isLoading={start.isPending}
          onClick={() => start.mutate(needsRange ? { kind, from, to } : { kind })}
        >
          Export
        </Button>
      </div>
      {start.isError ? (
        <Alert variant="error">{csvExportErrorMessage(start.error)}</Alert>
      ) : start.isSuccess ? (
        <Alert variant="success">
          {start.data === "queued"
            ? "Export queued. The download link will arrive by e-mail."
            : "Export downloaded."}
        </Alert>
      ) : null}
    </Container>
  )
}
