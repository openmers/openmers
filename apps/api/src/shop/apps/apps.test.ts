import { applyDraft, createDraft, editDraft, reindexProduct } from "@openmers/core"
import { afterAll, afterEach, expect, it, vi } from "vitest"
import { testCodeRunner } from "../../admin/storeApps/__testing__/codeRunner"
import { routeGroup } from "../../middleware/rateLimit"
import { commerceHarness, NOW, signedIn } from "../checkout/testHarness"

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())
const closers: (() => void)[] = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const close of closers.splice(0)) close()
})

async function setup() {
  const h = await commerceHarness(closers)
  Object.assign(h.platform, { codeRunner })
  const adminId = h.run(
    `INSERT INTO admin_users (public_id, email, name, status, created_at, updated_at)
     VALUES ('adm_app', 'app@example.com', 'App', 'active', ?, ?)`,
    NOW,
    NOW,
  )
  h.run(
    `INSERT INTO admin_role_assignments (admin_user_id, role_id, channel_id, created_at)
     SELECT ?, id, NULL, ? FROM roles WHERE code = 'super_admin'`,
    adminId,
    NOW,
  )
  const ctx = { platform: h.platform, now: NOW, actor: { type: "admin" as const, id: adminId } }
  const manifest = {
    name: "Licences",
    records: ["licence"],
    functions: { verify: { file: "verify.js" }, secret: { file: "verify.js" } },
    page: { file: "admin.tsx" },
    storefront: {
      pages: [{ title: { en: "Check a licence", tr: "Lisans sorgula" }, file: "shop.tsx" }],
      product: { file: "part.tsx", load: "verify" },
      functions: ["verify"],
    },
  }
  const { publicId } = await createDraft(ctx, { key: "licences" })
  const { revision } = await editDraft(ctx, {
    publicId,
    files: {
      "app.json": JSON.stringify(manifest),
      "verify.js": `export default async (input, { store }) => {
        if (input === "bad") throw new Error("No such licence")
        return { input, me: await store("me"), customer: await store("customer") }
      }`,
      "admin.tsx": "export default () => <p>staff only</p>",
      "shop.tsx": `import { label } from "./label"\nexport default () => <p>{label}</p>`,
      "label.ts": `export const label = "Licence"`,
      "part.tsx": `import { useState } from "react"
import { Button } from "@openmers/shop-ui"
export default ({ loaded, product }) => {
  const [open] = useState(product.id === "prd_1")
  if (product.id === "boom") throw new Error("no such thing")
  return <Button onClick={() => {}}>{open ? "Open" : "Shut"} {loaded.input.product.id}</Button>
}`,
    },
  })
  await applyDraft(ctx, { publicId, revision })
  return h
}

it("tells the storefront what there is, and gives visitors only the code of a view", async () => {
  const h = await setup()
  const res = await h.app.request("http://shop.test/api/catalog/channel-info")
  const info = (await res.json()) as { apps: unknown[] }
  expect(info.apps).toEqual([
    {
      key: "licences",
      pages: [{ path: "", title: expect.objectContaining({ en: "Check a licence" }) }],
      places: ["product"],
      product: true,
      version: 1,
      loads: { product: "verify" },
    },
  ])
  const code = await h.client().call("shop/apps/code", { app: "licences", view: "page:" })
  const { entry, modules, version } = code.json as {
    entry: string
    modules: Record<string, string>
    version: number
  }
  expect(version).toBe(1)
  expect(entry).toBe("shop.tsx")
  expect(Object.keys(modules).sort()).toEqual(["label.ts", "shop.tsx"])
  for (const view of ["page:other", "page", "constructor"]) {
    const none = await h.client().call("shop/apps/code", { app: "licences", view })
    expect(none.status).toBe(404)
  }
})

it("runs only what the app lists for visitors, and says which customer asks", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined)
  const h = await setup()
  const run = (
    client: { call: ReturnType<typeof h.client>["call"] },
    input: unknown,
    name = "verify",
  ) => client.call("shop/apps/run", { app: "licences", run: name, input })
  expect((await run(h.client(), "A1")).json).toEqual({
    ok: true,
    output: { input: "A1", me: null, customer: null },
    message: null,
  })
  const customer = await signedIn(h, "ada@example.com")
  const asked = (await run(customer, "A1")).json as { output: { customer: unknown } }
  expect(asked.output.customer).toEqual({ id: expect.stringMatching(/^cus_/) })

  expect((await run(h.client(), null, "secret")).status).toBe(404)
  expect((await run(h.client(), "x".repeat(20_001))).status).toBe(400)
  for (let n = 0; n < 12; n += 1) await run(h.client(), "bad")
  expect((await run(h.client(), "bad")).json).toMatchObject({
    ok: false,
    message: "No such licence",
  })
  // what is wrong with the server is not for them
  const broken = { ok: false, error: "UNAVAILABLE", message: "/srv/workerd ENOENT", logs: [] }
  Object.assign(h.platform, { codeRunner: { run: async () => broken } })
  expect((await run(h.client(), "A1")).json).toMatchObject({ message: "the app did not answer" })
  // visitors cannot stop an app by making it fail
  expect(h.one("SELECT failures FROM store_apps")).toBe(0)
  expect(routeGroup("/rpc/shop/apps/run")).toBe("appRun")
})

it("draws the first picture of a view with its first data", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined)
  const h = await setup()
  const view = async (view: string, props: unknown) =>
    (await h.client().call("shop/apps/view", { app: "licences", view, props })).json
  expect(await view("product", { product: { id: "prd_1" } })).toEqual({
    tree: [
      {
        id: 1,
        type: "ui:Button",
        props: { onClick: { $call: "1.onClick" } },
        children: ["Open", " ", "prd_1"],
      },
    ],
    loaded: { input: { product: { id: "prd_1" } }, me: null, customer: null },
    problem: null,
  })
  // a view that breaks is left to the browser, with the data that is there already
  expect(await view("product", { product: { id: "boom" } })).toMatchObject({
    tree: null,
    loaded: { me: null },
  })
  expect(await view("page:", {})).toMatchObject({ tree: [{ type: "p" }], problem: null })
  expect(routeGroup("/rpc/shop/apps/view")).toBe("appRun")
})

it("shows items as the shop sells them and adds them to what is in the cart", async () => {
  const h = await commerceHarness(closers)
  const variant = h.one<string>("SELECT public_id FROM product_variants WHERE sku = 'PEN-1'")
  await reindexProduct(h.platform, h.one<string>("SELECT public_id FROM products"), NOW)
  const shown = await h.client().call("shop/apps/items", { variants: ["var_none", variant] })
  expect(shown.json.items).toMatchObject([{ variant, price: 1000, options: "" }])
  const client = h.client()
  await client.call("shop/cart/addMany", { csv: "PEN-1,1" })
  const lines = [
    { variant, quantity: 2 },
    { variant: "var_none", quantity: 1 },
  ]
  const { json, status } = await client.call("shop/cart/addLines", { lines })
  expect(status).toBe(200)
  expect(json.results).toEqual([
    { variant, quantity: 2, status: "added" },
    { variant: "var_none", quantity: 1, status: "not_found" },
  ])
  expect(json.cart.lines).toMatchObject([{ variant, quantity: 3 }])
  for (const bad of [[], [{ variant, quantity: 0 }], Array(51).fill(lines[0])]) {
    expect((await client.call("shop/cart/addLines", { lines: bad })).status).toBe(400)
  }
})
