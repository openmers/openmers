import { expect, it } from "vitest"
import { type AfterStep, nextAfterStep } from "./after"

const steps = (...whens: AfterStep["when"][]) => whens.map((when) => ({ when }))
const next = (whens: AfterStep["when"][], ...said: boolean[]) =>
  nextAfterStep(steps(...whens), new Map(said.map((answer, index) => [index, answer])))

it("takes the way each answer leads to", () => {
  expect(next([])).toBeNull()
  // the first is shown whatever it says about the one before it
  expect(next(["declined", "always"])).toBe(0)
  const way: AfterStep["when"][] = ["always", "accepted", "declined"]
  expect(next(way, true)).toBe(1)
  expect(next(way, false)).toBe(2)
  // yes to both: the third was only for a no
  expect(next(way, true, true)).toBeNull()
  expect(next(way, true, false)).toBe(2)
  const cheaper = steps("always", "declined", "always")
  expect(nextAfterStep(cheaper, new Map([[0, true]]))).toBe(2)
  // sold out: the way goes on as if it was not there
  expect(nextAfterStep(steps(...way), new Map([[0, true]]), (index) => index !== 1)).toBeNull()
  expect(nextAfterStep(cheaper, new Map(), (index) => index > 0)).toBe(1)
})
