import { screen, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

it("keeps the menu and the page apart until the admin is here", async () => {
  let answer = () => {}
  const wait = new Promise<void>((resolve) => {
    answer = resolve
  })
  mockApi({
    "admin.me": async () => {
      await wait
      return me(["orders:read"])()
    },
  })
  const { container } = renderApp("/orders")

  await waitFor(() =>
    expect(container.querySelector('[data-slot="shell-skeleton"]')).toBeInTheDocument(),
  )
  expect(screen.getByText("Openmers")).toBeVisible()
  expect(container.querySelector('[data-slot="skeleton-page"]')).toBeInTheDocument()

  answer()
  expect(await screen.findByRole("navigation", { name: "Main" })).toBeInTheDocument()
  expect(container.querySelector('[data-slot="shell-skeleton"]')).not.toBeInTheDocument()
})
