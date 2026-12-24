import { fireEvent, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { base, row } from "./reviewsTestHelpers"

afterEach(() => vi.unstubAllGlobals())

describe("ReviewsPage errors", () => {
  it("explains a turned-off reviews app instead of a generic error", async () => {
    mockApi({
      ...base(["reviews:moderate"]),
      "admin.reviews.list": () => {
        throw new ApiFail("NOT_FOUND", 404)
      },
    })
    renderApp("/reviews?embedded=1")

    expect(
      await screen.findByText("Reviews are turned off. Turn them on above to moderate."),
    ).toBeInTheDocument()
  })

  it("opens the queue as soon as reviews are turned on", async () => {
    let enabled = false
    mockApi({
      ...base(["reviews:moderate", "settings:read", "settings:write"]),
      "admin.reviews.settings.get": () => ({ enabled }),
      "admin.reviews.settings.update": () => {
        enabled = true
        return { enabled }
      },
      "admin.reviews.list": () => {
        if (!enabled) throw new ApiFail("NOT_FOUND", 404)
        return { items: [row], nextCursor: null }
      },
    })
    renderApp("/reviews?embedded=1")

    await screen.findByText("Reviews are turned off. Turn them on above to moderate.")
    fireEvent.click(screen.getByRole("switch", { name: "Enable reviews" }))
    fireEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("Lovely")).toBeInTheDocument()
  })

  it("shows the API error message for a 404 while reviews are on", async () => {
    mockApi({
      ...base(["reviews:moderate"]),
      "admin.reviews.settings.get": () => ({ enabled: true }),
      "admin.reviews.list": () => {
        throw new ApiFail("NOT_FOUND", 404)
      },
    })
    renderApp("/reviews?embedded=1")

    expect(await screen.findByText("The record was not found.")).toBeInTheDocument()
    expect(screen.queryByText(/Reviews are turned off/)).not.toBeInTheDocument()
  })

  it("keeps the generic message for other queue errors", async () => {
    mockApi({
      ...base(["reviews:moderate"]),
      "admin.reviews.list": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    renderApp("/reviews?embedded=1")

    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
    expect(screen.queryByText(/Reviews are turned off/)).not.toBeInTheDocument()
  })
})
