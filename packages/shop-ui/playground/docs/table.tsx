import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@openmers/shop-ui"

export default function Example() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Size</TableHead>
          <TableHead>Chest</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>M</TableCell>
          <TableCell>96 cm</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  )
}
