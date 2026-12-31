import {
  Button,
  Container,
  Heading,
  Money,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { Download } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"
import { buildTaxSummaryCsv, type TaxSummaryCurrencyRow } from "./taxSummaryCsv"

function rateLabel(rateBp: number): string {
  return `${(rateBp / 100).toLocaleString(getLocale(), { maximumFractionDigits: 2 })}%`
}

function downloadCsv(currencies: readonly TaxSummaryCurrencyRow[], from: string, to: string) {
  const blob = new Blob([buildTaxSummaryCsv(currencies)], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = `tax-summary-${from}-${to}.csv`
  anchor.click()
  URL.revokeObjectURL(url)
}

/** Per-currency sales/refund base and tax by tax rate for the selected range, with a CSV download. */
export function TaxSummarySection({
  currencies,
  range,
}: {
  currencies: TaxSummaryCurrencyRow[]
  range: { from: string; to: string }
}) {
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading level="h2">{m.tax_summary()}</Heading>
        <Button
          variant="secondary"
          size="small"
          type="button"
          disabled={currencies.length === 0}
          onClick={() => downloadCsv(currencies, range.from, range.to)}
        >
          <Download aria-hidden />
          {m.download_csv()}
        </Button>
      </div>
      {currencies.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_taxed_sales_or_refunds_in_this_period()}
        </Text>
      ) : (
        currencies.map((row) => (
          <div key={row.currency} className="flex flex-col gap-2">
            <Text weight="plus">{row.currency}</Text>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell>{m.rate()}</TableHeaderCell>
                    <TableHeaderCell className="text-end">{m.sales_base()}</TableHeaderCell>
                    <TableHeaderCell className="text-end">{m.sales_tax()}</TableHeaderCell>
                    <TableHeaderCell className="text-end">{m.refund_base()}</TableHeaderCell>
                    <TableHeaderCell className="text-end">{m.refund_tax()}</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {row.rates.map((rate) => (
                    <TableRow key={rate.rateBp}>
                      <TableCell>{rateLabel(rate.rateBp)}</TableCell>
                      <TableCell className="text-end tabular-nums">
                        <Money amount={rate.salesBase} currency={row.currency} />
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        <Money amount={rate.salesTax} currency={row.currency} />
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        <Money amount={rate.refundBase} currency={row.currency} />
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        <Money amount={rate.refundTax} currency={row.currency} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        ))
      )}
    </Container>
  )
}
