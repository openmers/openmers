import { beforeEach, expect, it, vi } from "vitest"
import { importStock } from "./importStock"

const importCsv = vi.hoisted(() => vi.fn())
vi.mock("../../lib/repeatable", () => ({ repeatable: (send: () => unknown) => send() }))
vi.mock("../../lib/api", () => ({
  RpcError: class {},
  rpc: { admin: { stock: { levels: { importCsv } } } },
}))

const csv = (rows: number) =>
  ["sku,location,on_hand", ...Array.from({ length: rows }, (_, i) => `S${i},Main,1`)].join("\n")

beforeEach(() => {
  importCsv.mockReset()
})

it("sends a long file in parts and reports lines of the whole file", async () => {
  importCsv.mockImplementation(async ({ csv: part }: { csv: string }) => {
    const total = part.split("\n").length - 1
    return { total, applied: total - 1, errors: [{ line: 2, message: "unknown sku" }] }
  })
  const result = await importStock(csv(250))
  expect(importCsv).toHaveBeenCalledTimes(3)
  expect(result).toMatchObject({ total: 250, applied: 247 })
  expect(result.errors.map((error) => error.line)).toEqual([2, 102, 202])
})

it("says how far it came when a later part fails", async () => {
  importCsv.mockResolvedValueOnce({ total: 100, applied: 100, errors: [] })
  importCsv.mockRejectedValueOnce(new Error("offline"))
  await expect(importStock(csv(150))).rejects.toThrow("Stopped after 100 rows")
})
