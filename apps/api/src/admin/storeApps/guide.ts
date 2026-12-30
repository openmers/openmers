import { APP_COLORS, APP_GLYPHS } from "@openmers/contract/appIcon"
import { APP_LIBRARIES, SHOP_LIBRARIES } from "@openmers/contract/appLibraries"
import { APP_PLACES } from "@openmers/contract/appPlaces"
import { APP_PERMISSIONS, STORE_APP_EVENTS } from "@openmers/core"
import { z } from "zod"
import type { AdminRouteMeta } from "../../rpc/adminRoute"
import { PAGE_RULES } from "./pageRules"

const RULES = `# Small apps of this shop

First decide what is needed, and tell the admin which way you chose:
1. Built in? Switch it on and set it up. Never rebuild it.
2. Built in but something small is missing? Write an app with only that part; read the shop's data, do not copy it.
3. Not there at all? Write a new app.
A wish with several parts: put every part in tasks_set first, each with its way (built in, small addition, new app),
and the choices all parts share in decisions. Then finish one part after the other, one draft each, and keep the list
up to date. Two parts must not do the same thing; one app owns each kind of data. Skip what cannot be done and say why.
Never say an app does more than its files do: where a field stands, what it looks like and when it runs are what you
wrote, not what was wished. What this guide does not list is not possible; say so before you build the nearest thing.
Do not ask in between unless a choice changes what the shop does; take the usual one and name it.
Look at storeApps_list first: a live app or an open draft may already do it.

## Steps
storeApps_drafts_create → storeApps_drafts_files_write (all files at once) → fix the "problems" it answers →
storeApps_drafts_try for every function, with input like the real one → for an app with events, or one that changes the
shop or reaches buyers, storeApps_drafts_rehearse → storeApps_drafts_look: read whether the page
shows what it should, and press its buttons → after three failed repairs stop and tell
the admin what fails. Then give the link /settings/apps/drafts/<id>: only the admin can apply it. Never say it is
live. End with what it does, what is missing and what you could not try, for every part.
Try with data of your own; do not change the products, stock or orders of the shop to try something: that is what
storeApps_drafts_rehearse is for. It makes a copy of the shop, runs your steps there and throws the copy away, e.g.
[{ "run": "save", "input": { ... } }, { "call": "orders.cancel", "input": { "id": "ord_..." } }, { "run": "mine", "customer": "cus_..." }].
Events of a step reach the draft's functions at once, as they would live. Pick a real order or product to start from, or
make one with a call. Nothing you do there needs approval, and nothing reaches a buyer or a payment provider: a refund of
a card payment fails there. Read what changed with a last call such as orders.get.

## Already in the shop
- Checkout address fields, each required, optional or hidden, with company and tax number; Turkish tax and identity
  numbers are checked, and Turkish provinces and districts suggested.
- Published legal pages (terms, distance sales): consent at checkout, the accepted text kept with the order and mailed.
- Cash on delivery can ask for a code sent to the buyer's phone (payment method setting phoneCode "sms").
- E-mails and SMS about the order; tracking links for PTT, Aras, MNG, Yurtiçi and other well-known carriers.
- Sets of different products sold at one price, stock taken from each: products_variants_setComponents.
- Return requests in the customer account, coupons, price lists, companies, wishlist, reviews, back in stock notices.
Not possible for a small app yet: pages in the customer account, payments, prices.

## Ready examples
Start from one when it fits: storeApps_drafts_create with "example", then read its files and change what the shop needs;
name the app and word its admin page in the admin's language. The page gets \`lang\` (en, tr, ar) in its props.
- appointments: a product sold with a time. The buyer picks a free one on the product page, it is held while they check
  out, confirmed by the order, given back when cancelled, and a reminder goes out the day before. Create the
  product with fulfillmentType "digital" when nobody ships it: no delivery is then asked or charged.
- loyalty-points: points for completed orders, taken back on refunds, which customers turn into store credit at /apps/<key>.
- cart-share: a button on the cart page makes a link of the cart; who opens it puts everything into their own cart.
- team-tasks: a shared to-do list in the admin; the simplest start for a page that keeps records.
They also show how to write a race-free booking (records.claim) and a balance (records.update).

## The app store
storeApps_catalog lists apps by others, each version checked before it was listed. Look there before you write a new app,
and offer one that fits: storeApps_drafts_fromStore opens its draft. Say who made it, what it may do and which services it
talks to. Newer versions go live by themselves within an hour, or with storeApps_drafts_update now; one that asks for new rights waits as a draft. An app from anywhere else is not added; its owner can
upload the folder of their own app under Settings → Apps.

## Repairing an app that fails
storeApps_list shows its error, storeApps_check checks it now. Open a draft of it, read its files and, for a service,
its current documentation; change only what broke, try it, and give the draft's link with what broke and what you
changed. At most three tries, then say what you found.`

/** How the files of an app are written; the skill for coding agents in the docs has it too. */
const FILES = `## Files (at most 50, 512 KB)
Everything is TypeScript, in folders by who uses it: app.json at the top, functions/ (server), admin/ (page of the staff),
storefront/ (what visitors see), lib/ (types and code they share), tests/ (never uploaded). Import own files by path:
"../lib/note". Older apps have .js functions beside app.json; those go on working.
app.json: { "name", "description", "icon": { "glyph": "package", "color": "orange" }, "permissions": [], "records": [], "functions": { "add": { "file": "functions/add.ts" } },
  "page": { "file": "admin/page.tsx" }, "events": [{ "on": "order.placed", "run": "add" }],
  "schedules": [{ "cron": "0 9 * * *", "run": "add" }],
  "checkout": { "fields": [{ "key": "idNo", "label": { "en": "ID number", "tr": "TC kimlik no" }, "required": true, "place": "address" }],
    "rule": "check" },
  "storefront": { "pages": [{ "path": "", "title": { "en": "Check a licence", "tr": "Lisans sorgula" }, "file": "storefront/page.tsx" }],
    "product": { "file": "storefront/tester.tsx" }, "cart": { "file": "storefront/cart.tsx", "load": "verify" }, "functions": ["verify"] },
  "buyers": { "orderInfo": true, "mail": true, "credit": { "dailyMax": 10000 } },
  "services": [{ "host": "api.example.com", "key": "EXAMPLE_KEY" }] }
icon is the app's sign in the menu, drawn in the shop's own style. glyph: ${APP_GLYPHS.join(", ")}. color: ${APP_COLORS.join(", ")}.
Ask only for the permissions the calls need. Schedules use the shop's own time zone; five minutes is the finest step.

A function is a .ts file whose default export is an AppFunction<Input, Output> of "@openmers/app": async (input, { store, log })
=> output. At most 10 seconds, no npm packages, no files or variables, no network but fetch below. await store(call, input)
is the only way out; it throws what went wrong. store<Note>("records.get", ...) types a record's data; calls of the shop
are typed by their name. AppStore, AppRecord, AppEvent, CheckoutInput and CheckoutVerdict are types there too.
- An event or schedule passes { id, event, data }; data holds public ids, e.g. { order: "ord_..." }, or
  { product, variant } for stock.low. A run can come
  twice: use data's id as the record key, so the second one changes nothing.
- records.get { type, key }, records.list { type, prefix?, after?, limit? }, records.put { type, key, data, expiresAt? },
  records.remove { type, key }. get answers null or { key, data, version, expiresAt }; list an array of those.
- records.claim { type, key, data, expiresAt? } takes a free key for one caller only and fails with "taken" for the
  others: use it for slots, seats and numbers. records.update { type, key, data, ifVersion } fails when the record
  changed since you read it: use it for balances and counters, then read again and retry.
- fetch { method?, url, headers?, body? } asks an outside service listed in services and answers { status, contentType,
  location, text }. Write {{EXAMPLE_KEY}} (or {{base64:EXAMPLE_KEY}}) where the saved key belongs; code never sees its
  value. First read the service's documentation (web_get), ask for the key (serviceKeys_request) and try one harmless
  read. A draft can only read, and only where a saved key may go. Check status, and say in the page what failed.
  {{base64:USER_KEY:PASSWORD_KEY}} joins two keys for HTTP Basic. A service may have "label" (shown for the key, { en, tr })
  and "optional": true (goes live without it). services answers [{ host, key, ready }]; shop.open("/keys") leads to its keys.
- "sms": { "send": "deliver" } in app.json makes an app send the shop's text messages (order messages, phone codes,
  campaigns, automations). It gets { id, to: "+90555...", text, kind: "info" | "marketing" } and answers { id }, or { refused }
  with why this number never gets it; it throws to be asked again. An id can come twice: keep a record, send once. Nothing is handed over before store("sms.ready", { ready: true }).
- "health": "check" in app.json names a function for the daily check of an app that depends on others: it reads
  (a harmless fetch), compares the fields it needs and throws a plain sentence when they changed. The owners are told
  after two failures in a row; after ten the app's events and schedules stop until someone resumes it.
- storefront shows views to everyone who visits the shop: pages at /apps/<key> (or /apps/<key>/<path>), and
  one part each at: ${APP_PLACES.join(", ")}. checkout is below the steps
  of the checkout, checkoutSummary below its totals; order is the page of an order, also right after buying; footer is the bottom
  of every page but the checkout. The cart part is not on an order the shop prepared. Only the functions listed there can be run by visitors, sixty times a minute each, five seconds at
  most. Anyone can call them with any input: check it, answer only what is public, never list records or other people's
  data. customer answers { id } of the signed-in customer or null; take who asks from there, never from the input. To try
  that in a draft give storeApps_drafts_try a customer. Look with view "page:" or a place, e.g. "cart". Offer a menu link to the page.
- orderInfo.put { order, info: [{ label, value }] } (needs buyers.orderInfo) keeps lines on an order that its buyer sees
  in the account and in the e-mails sent about it later: a licence number, a pickup code. It replaces the app's own
  lines. mail.send { key, order | customer, subject, text } (needs buyers.mail) writes to the buyer of an order or to a
  customer by id, never to an address; subject and text may be { en, tr }; one key is sent once, so name it after what
  it is about, e.g. "reminder:" + id. Greeting and order link are added. Only about their order or booking, never
  advertising. A draft sends nothing and answers what the buyer would read.
- credit.give { key, customer, amount, reason } (needs buyers.credit) gives a customer store credit they can spend at
  checkout; amount is in minor units of the shop's currency, one key gives once, and dailyMax caps what one customer gets
  in a day. Take the points or whatever it is for away first, keep the key with it, and give again if unsure.
  Rewards are money: unless the admin names a rate, give back 1 to 5 percent of an order, and say the rate.
- shop answers { currency, lang, timeZone }. Code runs in UTC: use timeZone for anything about days and hours.
- me answers { id, name } of the person using the page, null for an event or schedule.
- checkout.fields are asked in the checkout, where "place" says: "contact" (below the e-mail address), "address" (last field of the
  address) or "payment" (default, below the payment methods). There is no other place. type "text" (default), "checkbox" (value "yes"), "choice" with
  options [{ value, label }], or "hidden", which your view in the shop fills with shop.answer("idNo", value). The order keeps them: orders.get → order.buyer.checkoutFields, with customers:read_pii.
- checkout.rule names a function asked right before a buyer's order is placed; nothing goes around it. It gets { cart,
  lang, currency, total, paymentMethod, holdUntil, email, shippingAddress, billingAddress, lines: [{ variant, sku, name,
  quantity }], fields: { idNo } } and returns null to accept, or { message, field? } to refuse; write message in the
  buyer's lang. One second at most, the shop read-only. It can be asked twice for one order. To keep a slot while the
  buyer pays, update its record's expiresAt to holdUntil.
- In a draft the records work (kept apart, dropped when it closes), but the shop can only be read; calls that change
  it work in a rehearsal and once the app is applied.

The page is a .tsx file, its default export is a React 19 component. It may import react, @openmers/ui, @openmers/ui/icons, @openmers/app, its own files and the libraries below; nothing else can be installed. const { shop } from "@openmers/app": await shop.run("add", input)
runs a function. The page has no network, cookies or storage. Every control, title and table must come
from @openmers/ui; a draft with plain <button>, <input>, <select>, <textarea>, <table>, <h1> or <style> cannot be applied.
There are Container, Heading, Text,
Button, Input, Label, Textarea, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, Switch, Checkbox, Table,
TableHeader, TableRow, TableHeaderCell, TableBody, TableCell, StatusBadge color="green|orange|red|grey", Badge, Alert
variant="error|success|warning|info", Empty, Skeleton, IconButton, Tabs, toast.success and more; lay them out with Tailwind layout classes (flex, grid, gap-4, p-4 ...).
Show loading, empty and error states, in the admin's language.
await shop.upload(file) puts an image from a file field into the media library and answers { id, url }: keep the url in a
record, never the image itself. It needs "media:write", works in the admin page only, and once the app is applied.
Libraries (only those a page imports are loaded; use one instead of writing its like):
${Object.entries(APP_LIBRARIES)
  .map(([name, use]) => `- ${name}: ${use}`)
  .join("\n")}
A view of the shop is such a component too, but takes its controls from @openmers/shop-ui (and /icons), never @openmers/ui: these are
shadcn/ui parts with shadcn's own props (Button variant="outline" size="sm", Input, Label, NativeSelect, Card, Alert variant="destructive",
Badge, Empty, Skeleton, Spinner ...), and they take the colours, corners and font of the shop's theme by themselves. Style with its tokens
(bg-card, text-muted-foreground, border-border ...), never with fixed colours; plain h2 and p are fine there. A page gets { lang, query }. A part gets { lang, path }, where path is the app's own page, and
of its place: product { id, title }, collection { slug, title }, cart { lines: [{ variant, name, quantity, personalized }] },
order { number }. Name the function of its first data next to its file, e.g. "cart": { "file": "storefront/cart.tsx", "load": "look" }:
it runs while the code is on its way, gets the same props as input, and its answer is the prop \`loaded\`. That is much
faster than useEffect; in the shop it has to be in storefront.functions, and "page" takes load too. Write its texts in lang. In the shop only: shop.items([variant ids, at most 50]) answers [{ variant, slug, name, options, price,
was, currency, stockBucket, image: { url } }] as this visitor sees them, never take names or prices from anyone else;
shop.addToCart([{ variant, quantity }]) adds to the visitor's cart and answers { added, refused: [variant], cart: path },
only in an app with a cart part; shop.share({ path, text, by: "device" | "whatsapp" | "copy" }) passes a page of the shop
on and answers "shared", "opened", "copied" or "cancelled". The last two work only right after a press. shop.open("/cart") or a link with href="/cart" leads to a page of the shop; links to other sites are dropped. A view is drawn
on the server first and is in the page at once; in the browser its code runs apart from the page: no window, document or
storage, a ref holds no element, event.target has value, checked and name, and new FormData(event.currentTarget) works in
onSubmit. Images: the shop's own (shop.items, shop.upload). Of the libraries only ${SHOP_LIBRARIES.join(", ")} work there. No heading: the page
has one. Keep it light and let it work on a phone. A part renders null when it has nothing to say there.

## Example
app.json { "name": "Depot notes", "description": "A packing note for every new order.", "permissions": ["orders:read"],
  "records": ["note"], "functions": { "add": { "file": "functions/add.ts" }, "list": { "file": "functions/list.ts" } },
  "page": { "file": "admin/page.tsx", "load": "list" }, "events": [{ "on": "order.placed", "run": "add" }] }
lib/note.ts export type Note = { number: string }
functions/add.ts import type { AppEvent, AppFunction } from "@openmers/app"
import type { Note } from "../lib/note"
const add: AppFunction<AppEvent> = async ({ data }, { store }) => {
  const { order } = await store("orders.get", { id: data.order })
  const note: Note = { number: order.number }
  await store("records.put", { type: "note", key: data.order, data: note })
}
export default add
functions/list.ts import type { AppFunction } from "@openmers/app"
import type { Note } from "../lib/note"
const list: AppFunction = (_input, { store }) => store<Note>("records.list", { type: "note" })
export default list
admin/page.tsx import type { AppRecord } from "@openmers/app"
import { Container, Heading, Text } from "@openmers/ui"
import type { Note } from "../lib/note"
export default function Page({ loaded }: { loaded: AppRecord<Note>[] }) {
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h1">Depot notes</Heading>
      {loaded.length === 0 ? <Text>No orders yet.</Text> : null}
      {loaded.map((note) => <Text key={note.key}>Pack order {note.data.number}</Text>)}
    </Container>
  )
}

## On a computer with the shop's source
pnpm app new <name> makes a folder with one file of each kind, pnpm app dev <folder> puts every saved change live in the
shop there, pnpm app test <folder> runs tests/*.test.ts, pnpm app check <folder> says what a shop would refuse and which
effects are not needed, pnpm app skills <folder> brings the skills for coding agents there. A test:
import { openShop } from "@openmers/app/testing"
it("notes an order", async () => {
  const shop = await openShop() // sells one product, a pen for 10.00 USD
  const order = await shop.visitor().order()
  expect(await shop.admin("list")).toMatchObject([{ key: order.id }])
})
Also shop.customer(email), visitor.run(name, input), shop.unattended(name, input), shop.event(name, data), shop.call(admin
call, input), shop.service(host, (request) => ({ status, body })), shop.mails() and shop.product.`

const hasSwitch = (input: unknown) =>
  input instanceof z.ZodObject && Object.hasOwn(input.shape, "enabled")

type Routes = ReadonlyMap<string, AdminRouteMeta>

/** The files, events and shop calls of an app, the last two read from the code. */
export function appReference(routes: Routes): string {
  const calls = new Map<string, string[]>()
  for (const [route, { access, agentTool }] of routes) {
    if (!agentTool) continue
    const name = route.replace("POST /admin/", "").replaceAll("/", ".")
    if (!APP_PERMISSIONS.includes(access as (typeof APP_PERMISSIONS)[number])) continue
    const list = calls.get(access) ?? []
    calls.set(access, [...list, agentTool.risk === "read" ? name : `${name}*`])
  }
  return [
    FILES,
    PAGE_RULES,
    `## Events\n${STORE_APP_EVENTS.join(", ")}`,
    "## Shop calls by permission (* changes the shop)",
    "Input and output are those of the agent tool for the same call: load its area to see the fields.",
    ...[...calls].map(([permission, names]) => `- ${permission}: ${names.join(", ")}`),
  ].join("\n")
}

/** How the shop's own assistant makes an app; built-in features are read from the code. */
export function appGuide(routes: Routes): string {
  const builtIn: string[] = []
  for (const [route, { agentTool, input }] of routes) {
    const path = route.replace("POST /admin/", "").split("/")
    if (!agentTool || path[0] === "storeApps" || path[0] === "agents" || !hasSwitch(input)) continue
    builtIn.push(`- ${agentTool.name ?? path.join("_")}: ${agentTool.summary}`)
  }
  return [RULES, `## Built in, with a switch\n${builtIn.join("\n")}`, appReference(routes)].join(
    "\n\n",
  )
}
