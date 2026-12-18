import { screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiFail, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => {
  localStorage.clear()
  vi.unstubAllGlobals()
})

describe("StoreFields", () => {
  it("shows a message when the tax countries query fails", async () => {
    mockApi({
      "admin.me": () => {
        throw new ApiFail("SETUP_REQUIRED", 403)
      },
      "admin.setup.taxCountries": () => {
        throw new ApiFail("INTERNAL", 500)
      },
    })
    renderApp("/")

    expect(await screen.findByText("Something went wrong on the server.")).toBeInTheDocument()
  })
})
