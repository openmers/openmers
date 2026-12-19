import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { CustomerBulkTagDialog } from "./CustomerBulkTagDialog"

describe("CustomerBulkTagDialog", () => {
  it("caps the tag input at 40 characters", () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <CustomerBulkTagDialog
          action="add"
          customerIds={["cus_1"]}
          onClose={() => undefined}
          onDone={() => undefined}
        />
      </QueryClientProvider>,
    )

    expect(screen.getByLabelText("Tag")).toHaveAttribute("maxlength", "40")
  })
})
