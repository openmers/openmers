import { describe, expect, it, vi } from "vitest"
import {
  type ExternalTaxAmount,
  type ExternalTaxInput,
  type ExternalTaxPort,
  quoteWithFallback,
} from "./externalTaxPort"

const input: ExternalTaxInput = {
  address: { country: "TR", region: "34" },
  lines: [{ id: "line-1", amount: 1000, category: "standard" }],
}

const internal: ExternalTaxAmount[] = [{ id: "line-1", tax: 200, rateBp: 2000 }]
const internalCalc = () => internal

function portReturning(quote: ExternalTaxPort["quote"]): ExternalTaxPort {
  return { quote }
}

describe("quoteWithFallback", () => {
  it("returns the external quote and marks the source", async () => {
    const external = [{ id: "line-1", tax: 180, rateBp: 1800 }]
    const port = portReturning(async () => ({ ok: true, taxes: external }))

    await expect(quoteWithFallback(port, input, internalCalc)).resolves.toEqual({
      source: "external",
      taxes: external,
    })
  })

  it("falls back when the service refuses the quote", async () => {
    const port = portReturning(async () => ({ ok: false, reason: "unsupported region" }))

    await expect(quoteWithFallback(port, input, internalCalc)).resolves.toEqual({
      source: "fallback",
      taxes: internal,
    })
  })

  it("falls back when the service throws", async () => {
    const port = portReturning(async () => {
      throw new Error("network down")
    })

    await expect(quoteWithFallback(port, input, internalCalc)).resolves.toEqual({
      source: "fallback",
      taxes: internal,
    })
  })

  it("falls back on timeout and clears the timer", async () => {
    let cleared = false
    const timer = (fn: () => void) => {
      queueMicrotask(fn)
      return () => {
        cleared = true
      }
    }
    const port = portReturning(() => new Promise(() => {}))

    await expect(
      quoteWithFallback(port, input, internalCalc, { timeoutMs: 5, setTimer: timer }),
    ).resolves.toEqual({ source: "fallback", taxes: internal })
    expect(cleared).toBe(true)
  })

  it("passes the same input to the built-in calculator", async () => {
    let seen: ExternalTaxInput | undefined
    const port = portReturning(async () => ({ ok: false }))

    await quoteWithFallback(port, input, (value) => {
      seen = value
      return internal
    })

    expect(seen).toBe(input)
  })

  it.each([
    ["NaN tax", [{ id: "line-1", tax: Number.NaN }]],
    ["negative tax", [{ id: "line-1", tax: -1 }]],
    ["fractional tax", [{ id: "line-1", tax: 1.5 }]],
    ["unknown id", [{ id: "line-9", tax: 1 }]],
    ["out of range rate", [{ id: "line-1", tax: 1, rateBp: 10_001 }]],
    [
      "duplicate id",
      [
        { id: "line-1", tax: 1 },
        { id: "line-1", tax: 1 },
      ],
    ],
    ["not an array", null],
  ])("falls back on a malformed answer: %s", async (_name, taxes) => {
    const reasons: unknown[] = []
    const port = portReturning(async () => ({ ok: true, taxes }) as never)

    await expect(
      quoteWithFallback(port, input, internalCalc, { onFallback: (err) => reasons.push(err) }),
    ).resolves.toEqual({ source: "fallback", taxes: internal })
    expect(reasons).toHaveLength(1)
    expect(reasons[0]).toBeInstanceOf(Error)
  })

  it("rejects more entries than sent lines", async () => {
    const two: ExternalTaxInput = {
      ...input,
      lines: [...input.lines, { id: "line-2", amount: 1, category: "standard" }],
    }
    const port = portReturning(async () => ({
      ok: true,
      taxes: ["line-1", "line-2", "line-3"].map((id) => ({ id, tax: 1 })),
    }))
    const r = await quoteWithFallback(port, two, internalCalc)
    expect(r.source).toBe("fallback")
  })

  it("reports the thrown reason to onFallback", async () => {
    const boom = new Error("network down")
    const onFallback = vi.fn()
    const port = portReturning(async () => {
      throw boom
    })

    await quoteWithFallback(port, input, internalCalc, { onFallback })

    expect(onFallback).toHaveBeenCalledWith(boom)
  })
})
