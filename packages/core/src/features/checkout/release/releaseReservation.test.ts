import { describe, expect, it } from "vitest"
import { releaseReservationStatements } from "./releaseReservation"

describe("releaseReservationStatements", () => {
  it("treats a corrupt snapshot as an empty allocation", () => {
    const empty = releaseReservationStatements({ id: 1, snapshot: "{}" }, 0)
    const corrupt = releaseReservationStatements({ id: 1, snapshot: "{not json" }, 0)
    expect(corrupt).toHaveLength(empty.length)
  })

  it("still releases stock for a valid allocation", () => {
    const empty = releaseReservationStatements({ id: 1, snapshot: null }, 0)
    const snapshot = JSON.stringify({ allocation: [{ variantId: 1, locationId: 1, quantity: 2 }] })
    const valid = releaseReservationStatements({ id: 1, snapshot }, 0)
    expect(valid.length).toBeGreaterThan(empty.length)
  })
})
