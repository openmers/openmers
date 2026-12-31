import { OFFER_KINDS } from "@openmers/contract/offers"
import { cleanup, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderWithQuery } from "../../test/renderWithQuery"
import { readyOnes, TemplatePicture } from "./TemplatePicture"

it("draws every ready sales tool with its own words and prices", () => {
  mockApi({ "admin.me": me(["promotions:read"]) })
  for (const kind of OFFER_KINDS) {
    for (const { id, hint } of readyOnes(kind)) {
      expect(hint).not.toBe("")
      const { container } = renderWithQuery(<TemplatePicture kind={kind} id={id} />)
      expect(container).not.toBeEmptyDOMElement()
      expect(container.textContent).not.toBe("")
      cleanup()
    }
  }
  renderWithQuery(<TemplatePicture kind="bundle" id="quantity" />)
  expect(screen.getByText("Buy more, pay less")).toBeInTheDocument()
  expect(screen.getByText("You save 10%")).toBeInTheDocument()
  vi.unstubAllGlobals()
})
