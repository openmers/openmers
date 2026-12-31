import { popupPrize } from "@openmers/contract"
import { expect, it } from "vitest"
import { drawPrize } from "./signUp"

it("draws each slice as often as its weight says", () => {
  const prizes = [1, 0, 3].map((weight) => popupPrize.parse({ weight }))
  expect([0, 0.24, 0.25, 0.99].map((pick) => drawPrize(prizes, pick))).toEqual([0, 0, 2, 2])
  expect(drawPrize([], 0.5)).toBeNull()
})
