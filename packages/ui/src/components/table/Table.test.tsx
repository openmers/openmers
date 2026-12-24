import { render, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it } from "vitest"
import { Table, TableCell } from "./Table"

const tableMarkup = (
  <tbody>
    <tr>
      <td>#1001</td>
      <td>Paid</td>
    </tr>
  </tbody>
)

// Table parts are rendered inside the elements the HTML parser requires around them.
const inTable = (section: ReactNode) => <table>{section}</table>
const inRow = (cell: ReactNode) =>
  inTable(
    <tbody>
      <tr>{cell}</tr>
    </tbody>,
  )

describe("Table", () => {
  it("renders a table with the base classes and its content", () => {
    render(<Table>{tableMarkup}</Table>)

    const _table = screen.getByRole("table")
    expect(screen.getByRole("cell", { name: "#1001" })).toBeInTheDocument()
    expect(screen.getByRole("cell", { name: "Paid" })).toBeInTheDocument()
  })

  it("passes rest props and merges a consumer class", () => {
    render(
      <Table data-testid="table" className="table-fixed">
        {tableMarkup}
      </Table>,
    )

    const table = screen.getByTestId("table")
    expect(table).toHaveClass("table-fixed", "w-full")
  })
})

describe("Table sections", () => {
  it("merges consumer classes on each part", () => {
    const { container } = render(inRow(<TableCell className="w-24 custom-class">Order</TableCell>))

    expect(container.querySelector("td")).toHaveClass("w-24", "custom-class")
  })
})
