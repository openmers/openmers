import { Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from "@openmers/ui"

export default function Example() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHeaderCell>Item</TableHeaderCell>
          <TableHeaderCell>Pieces</TableHeaderCell>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>Blue mug</TableCell>
          <TableCell>2</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  )
}
