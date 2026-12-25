import type { AppRecord } from "@openmers/app"
import {
  Container,
  Empty,
  Heading,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@openmers/ui"
import { ClipboardList } from "@openmers/ui/icons"
import type { Sale } from "../lib/register"

export default function Page({ loaded }: { loaded: AppRecord<Sale>[] }) {
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h1">Licence check</Heading>
      {loaded.length === 0 ? (
        <Empty icon={ClipboardList} title="No orders with a licence yet" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Order</TableHeaderCell>
              <TableHeaderCell>Holder</TableHeaderCell>
              <TableHeaderCell>Ends</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loaded.map(({ key, data }) => (
              <TableRow key={key}>
                <TableCell>{data.number}</TableCell>
                <TableCell>{data.holder}</TableCell>
                <TableCell>{data.until}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Container>
  )
}
