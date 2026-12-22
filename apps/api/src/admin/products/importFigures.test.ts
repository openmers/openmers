import { describe, expect, it } from "vitest"
import { rpcTestClient } from "../../rpc/__testing__/hc"
import { cookieOf, HOST, harness, OWNER, pair } from "./__testing__/harness"

type Result = {
  counts: Record<string, number>
  rows: { line: number; ok: boolean; status?: string; message?: string }[]
}

async function shop() {
  const h = await harness()
  const store = { name: "Shop", country: "US", currency: "USD", lang: "en", timezone: "UTC" }
  await h.call("setup/create", { ...OWNER, store: { ...store, pricesIncludeTax: false } })
  const { email, password } = OWNER
  const cookie = pair(cookieOf(await h.call("auth/login", { email, password })))
  const { products } = rpcTestClient(h.app, HOST, cookie).admin
  h.setup()
  const load = async (csv: string, dryRun = false) => {
    const response = await products.importCsv.$post({ json: { csv, dryRun } })
    const body = (await response.json()) as Result
    if (response.status !== 200) throw new Error(JSON.stringify(body))
    return body
  }
  const list = async () => {
    const response = await products.list.$post({ json: { limit: 10 } })
    const { items } = (await response.json()) as {
      items: { name: string; price: { min: number } | null; available: number | null }[]
    }
    return Object.fromEntries(items.map((item) => [item.name, [item.price?.min, item.available]]))
  }
  return { load, list }
}

describe("price and stock columns of the product CSV", () => {
  it("previews without writing, then sets both, also from a semicolon file", async () => {
    const { load, list } = await shop()
    const csv =
      'sku;name;taxCategoryCode;price;stock\nA;Mug;standard;19,90;5\nB;"Cup; big";standard;;'
    expect((await load(csv, true)).counts).toMatchObject({ created: 2, failed: 0 })
    expect(await list()).toEqual({})

    expect((await load(csv)).counts).toMatchObject({ created: 2, failed: 0 })
    const items = await list()
    expect(items.Mug).toEqual([1990, 5])
    expect(items["Cup; big"]?.[0]).toBeUndefined()

    const again = await load("sku,name,taxCategoryCode,price\nA,Mug,standard,25")
    expect(again.rows).toMatchObject([{ line: 2, ok: true, status: "updated" }])
    expect((await list()).Mug).toEqual([2500, 5])
  })

  it("refuses an unclear price or stock before the row is written", async () => {
    const { load, list } = await shop()
    const result = await load(
      "sku,name,taxCategoryCode,price,stock\nA,Mug,standard,1.234,5\nB,Cup,standard,5,2.5\nC,Jar,standard,5,1",
    )
    expect(result.rows.map((row) => [row.line, row.ok])).toEqual([
      [2, false],
      [3, false],
      [4, true],
    ])
    expect(result.rows[0]?.message).toContain('got "1.234"')
    expect(Object.keys(await list())).toEqual(["Jar"])
  })
})
