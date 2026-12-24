import { render } from "@testing-library/react"
import { expect, it } from "vitest"
import { LanguageLabel } from "./LanguageLabel"

const flag = (code: string) =>
  render(<LanguageLabel code={code} />).container.querySelector("svg")?.innerHTML

it("shows the flag of the language, and of the country when the code names one", () => {
  expect(flag("tr")).toBeTruthy()
  expect(flag("en")).toBe(flag("en-US"))
  expect(flag("en-GB")).not.toBe(flag("en"))
})

it("shows the name alone when there is no flag", () => {
  const { container } = render(<LanguageLabel code="not a code" />)
  expect(container.querySelector("svg")).toBeNull()
  expect(container).toHaveTextContent("not a code")
})
