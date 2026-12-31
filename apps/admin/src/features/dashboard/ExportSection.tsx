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
import { Download } from "@openmers/ui/icons"
import { useState } from "react"
import { OptionIcon } from "../../components/OptionIcon"
import { m } from "../../paraglide/messages.js"
import { csvExportErrorMessage, useCsvExport } from "../reports/useCsvExport"

const KINDS = [
  { value: "orders", label: m.orders() },
  { value: "order_lines", label: m.order_lines() },
  { value: "customers", label: m.customers() },
  { value: "stock", label: m.stock() },
  { value: "low_stock", label: m.low_stock() },
  { value: "top_customers", label: m.top_customers() },
  { value: "promotions", label: m.promotions() },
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
      <Heading level="h2">{m.export_data()}</Heading>
      <Text size="small" className="text-muted-foreground">
        {m.downloads_as_csv_very_large_exports_are_queued()}
      </Text>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <Text size="small" className="text-muted-foreground">
            {m.data()}
          </Text>
          <Select value={kind} onValueChange={(value) => setKind(value as Kind)}>
            <SelectTrigger aria-label={m.export_data()} className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KINDS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  <OptionIcon of={item.value} />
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
                {m.from()}
              </Text>
              <DatePicker
                aria-label={m.export_from_day()}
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
                {m.to()}
              </Text>
              <DatePicker
                aria-label={m.export_to_day()}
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
          <Download aria-hidden />
          {m.export()}
        </Button>
      </div>
      {start.isError ? (
        <Alert variant="error">{csvExportErrorMessage(start.error)}</Alert>
      ) : start.isSuccess ? (
        <Alert variant="success">
          {start.data === "queued"
            ? m.export_queued_the_download_link_will_arrive_by()
            : m.export_downloaded()}
        </Alert>
      ) : null}
    </Container>
  )
}
