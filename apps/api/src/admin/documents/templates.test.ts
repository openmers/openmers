import { afterEach, describe, expect, it } from "vitest"
import { admin, commerceHarness, guestPurchase } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

async function setup() {
  const h = await commerceHarness(closers)
  const { order } = await guestPurchase(h)
  const a = await admin(h)
  const call = (name: string, input: unknown) => a.call(`admin/documents/${name}`, input)
  return { h, order, call }
}

describe("admin document templates", () => {
  it("prints the shop's own version of a packing slip until it is reset", async () => {
    const { order, call } = await setup()
    const slip = async () =>
      (await call("get", { orderId: order.id, kind: "packing_slip" })).json.html as string
    const first = await slip()
    const { json } = await call("templates/get", { id: "packing_slip" })
    expect(json).toMatchObject({ customized: false, name: null, fields: null })
    expect(json.variables).toContain("shop.name")

    const html = `${json.html}<p>Thank you, {{ order.number }}</p>`
    const saved = await call("templates/update", { id: "packing_slip", html })
    expect(saved.json).toMatchObject({ id: "packing_slip", customized: true })
    expect(await slip()).toContain(`<p>Thank you, ${order.number}</p>`)
    // a second change finds the row of the first
    await call("templates/update", { id: "packing_slip", html: "<p>Short</p>" })
    expect(await slip()).toContain("<p>Short</p>")
    const batch = await call("batch", { orderIds: [order.id] })
    expect(batch.json.html).toContain("<p>Short</p>")

    expect((await call("templates/delete", { id: "packing_slip" })).status).toBe(200)
    expect(await slip()).toBe(first)
  })

  it("refuses a body that cannot print and keeps what was there", async () => {
    const { call } = await setup()
    const broken = { id: "order_summary", html: "{{#each lines}}<p>{{ name }}</p>" }
    expect((await call("templates/update", broken)).status).toBe(400)
    expect((await call("templates/preview", { html: "{{ oops" })).status).toBe(400)
    const { json } = await call("templates/get", { id: "order_summary" })
    expect(json.customized).toBe(false)
    const named = await call("templates/update", { id: "order_summary", name: "Bill" })
    expect(named.status).toBe(400)
  })

  it("adds, prints and deletes a document of the shop's own", async () => {
    const { order, call } = await setup()
    const html = "<h1>{{ shop.name }}</h1>{{#each lines}}<p>{{ quantity }} {{ name }}</p>{{/each}}"
    const { json } = await call("templates/create", { name: "Gift note", html })
    const print = () => call("own", { orderId: order.id, id: json.id })
    const printed = await print()
    expect(printed.json.filename).toBe(`Gift-note-${order.number}.html`)
    expect(printed.json.html).toMatch(/<h1>.+<\/h1><p>\d+ .+<\/p>/)
    const list = await call("templates/list", {})
    expect(list.json.items.map((item: { kind: string }) => item.kind)).toEqual([
      "pick_list",
      "packing_slip",
      "order_summary",
      "delivery_note",
      "custom",
    ])
    await call("templates/delete", { id: json.id })
    expect((await print()).status).toBe(404)
  })

  it("prints one pick list with the chosen columns", async () => {
    const { h, order, call } = await setup()
    h.run("UPDATE stock_levels SET bin = 'C-7'")
    h.run("UPDATE order_lines SET fulfillment_type = 'physical'")
    const list = async () => (await call("pickList", { orderIds: [order.id] })).json.html as string
    expect(await list()).toContain("<td>C-7</td>")
    expect(await list()).toContain(`#${order.number}`)
    const save = (fields: string[]) => call("templates/update", { id: "pick_list", fields })
    expect((await save(["shelf"])).status).toBe(400)
    expect((await save(["quantity", "name"])).json.fields).toEqual(["quantity", "name"])
    expect(await list()).not.toContain("C-7")
    expect((await call("pickList", { orderIds: ["ord_nope"] })).status).toBe(404)
  })
})
