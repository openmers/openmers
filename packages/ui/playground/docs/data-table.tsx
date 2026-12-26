import {
  createDataTableColumnHelper,
  DataTable,
  DataTableSearch,
  DataTableTable,
  DataTableToolbar,
  Money,
  useDataTable,
} from "@openmers/ui"
import { useState } from "react"

type Product = { id: string; name: string; price: number }

const column = createDataTableColumnHelper<Product>()
const columns = [
  column.accessor("name", { header: "Name", enableSorting: true }),
  column.accessor("price", {
    header: "Price",
    cell: ({ row }) => <Money amount={row.original.price} currency="EUR" />,
  }),
]
const products: Product[] = [
  { id: "1", name: "Blue mug", price: 1290 },
  { id: "2", name: "Teapot", price: 3490 },
]

export default function Example() {
  const [search, setSearch] = useState("")
  const instance = useDataTable({
    data: products.filter((product) => product.name.toLowerCase().includes(search.toLowerCase())),
    columns,
    getRowId: (row) => row.id,
    search: { state: search, onSearchChange: setSearch },
  })
  return (
    <DataTable instance={instance}>
      <DataTableToolbar>
        <DataTableSearch placeholder="Search products" />
      </DataTableToolbar>
      <DataTableTable />
    </DataTable>
  )
}
