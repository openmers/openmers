import type { Outside } from "@openmers/core"
import { afterAll, expect, onTestFinished } from "vitest"
import { testCodeRunner } from "../admin/storeApps/__testing__/codeRunner"
import { signedIn } from "../shop/checkout/testHarness"
import { appFolderOf, appKeyOf, problemsOf, readAppFolder } from "./folder"
import { openApp } from "./openApp"

// `@openmers/app/testing`: a real shop in memory with the app of the test live in it. Functions run in the same
// closed runtime as in a shop, and orders go through the real checkout.

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())

export type ServiceRequest = {
  method: string
  url: string
  headers: Record<string, string>
  body: string | undefined
}
export type ServiceAnswer = { status?: number; body?: unknown }

type Shop = Awaited<ReturnType<typeof openApp>> & { key: string }
type Client = Awaited<ReturnType<typeof signedIn>>

function visitorOf(shop: Shop, client: Client, product: { variant: string }) {
  const runs = shop.visitor(client)
  let orders = 0
  return {
    /** Runs a function as this visitor; throws the message they would read. */
    async run<Output = unknown>(name: string, input?: unknown): Promise<Output> {
      const answer = await runs(name, input)
      if (!answer.ok) throw new Error(answer.message ?? `visitors cannot run ${name}`)
      return answer.output as Output
    },
    /**
     * Buys the product, pays on delivery and lets the app answer `order.placed`. Throws what a checkout rule
     * says. `fields` are the app's own checkout fields.
     */
    async order(options: { quantity?: number; fields?: Record<string, string> } = {}) {
      const { quantity = 1, fields = {} } = options
      const added = await client.call("shop/cart/addLine", { variant: product.variant, quantity })
      if (added.status !== 200) throw new Error(added.json.message)
      const own = Object.entries(fields).map(([key, value]) => [`${shop.key}.${key}`, value])
      orders += 1
      const { status, json } = await client.call(
        "shop/checkout/reserve",
        { paymentMethod: "cod", email: "visitor@example.com", appFields: Object.fromEntries(own) },
        { "idempotency-key": `test-order-${orders}` },
      )
      if (status !== 200) throw new Error(json.data?.refused?.message ?? json.message)
      await shop.work()
      return json.order as { id: string; number: string }
    },
  }
}

/**
 * Opens a shop with the app this test file belongs to. It sells one product, a pen for 10.00 USD with 5 in stock,
 * and closes when the test ends.
 */
export async function openShop() {
  const { testPath } = expect.getState()
  const folder = appFolderOf(testPath ?? process.cwd())
  const files = readAppFolder(folder)
  const problems = problemsOf(files)
  if (problems.length > 0) throw new Error(problems.join("\n"))

  const services = new Map<string, (request: ServiceRequest) => ServiceAnswer>()
  const outside: Outside = {
    resolve: async () => ["93.184.216.34"],
    fetch: async (url, init) => {
      const { hostname } = new URL(url)
      const answer = services.get(hostname)
      if (!answer) throw new Error(`the test gives no answer for ${hostname}: shop.service(...)`)
      const { status = 200, body = "" } = answer({
        method: init.method ?? "GET",
        url: String(url),
        headers: Object.fromEntries(new Headers(init.headers)),
        body: typeof init.body === "string" ? init.body : undefined,
      })
      const text = typeof body === "string" ? body : JSON.stringify(body)
      return { status, headers: new Headers(), text, cut: false }
    },
  }
  const closers: (() => void)[] = []
  onTestFinished(() => {
    for (const close of closers) close()
  })
  const key = appKeyOf(folder)
  const opened = await openApp({ key, files }, codeRunner, closers, outside)
  const product = {
    id: opened.one<string>("SELECT public_id FROM products"),
    title: "Pen",
    sku: "PEN-1",
    variant: opened.variant,
  }
  const listed = JSON.parse(files["app.json"] ?? "{}").services as
    | { host: string; key?: string }[]
    | undefined
  return {
    product,
    /** Runs a function as the page in the admin does. */
    admin: <Output = unknown>(name: string, input?: unknown) =>
      opened.admin(name, input) as Promise<Output>,
    /** Runs a function as an event or a schedule does: nobody is there. */
    unattended: <Output = unknown>(name: string, input: unknown = null) =>
      opened.execute(name, input, true) as Promise<Output>,
    /** Any call of the Admin API with every right, e.g. `call("orders.get", { id })`. */
    call: opened.call,
    /** Someone new in the shop, with a cart of their own. */
    visitor: () => visitorOf({ ...opened, key }, opened.client(), product),
    /** The same, signed in. */
    customer: async (email = "customer@example.com") =>
      visitorOf({ ...opened, key }, await signedIn(opened, email), product),
    /** Something happened in the shop, e.g. `event("order.cancelled", { order: id })`. */
    event: opened.event,
    /** Answers in the place of an outside service, and saves made-up values for the keys `app.json` lists for it. */
    async service(host: string, answer: (request: ServiceRequest) => ServiceAnswer) {
      services.set(host, answer)
      for (const { key } of listed?.filter((service) => service.host === host) ?? []) {
        if (!key) continue
        await opened.call("serviceKeys.save", { name: key, hosts: [host], value: `fake-${key}` })
      }
    },
    /** E-mails the app sent, oldest first. */
    mails: () =>
      (
        opened.sqlite.write
          .prepare(
            `SELECT payload FROM outbox WHERE kind = 'notify'
             AND json_extract(payload, '$.type') = 'app_message' ORDER BY id`,
          )
          .pluck()
          .all() as string[]
      ).map((payload) => {
        const { recipient, data } = JSON.parse(payload)
        const text = (data.paragraphs as { text: string }[]).map(({ text }) => text).join("\n")
        return { to: recipient as string, subject: data.subject as string, text }
      }),
  }
}

export type TestShop = Awaited<ReturnType<typeof openShop>>
