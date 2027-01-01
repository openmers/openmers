---
name: openmers-apps
description: Build an app for an Openmers shop. Use when someone wants to add a page, a check, a schedule, a checkout question or a connection to another service to an Openmers shop, or to connect outside software to one.
---

# Apps for Openmers shops

## Choose the kind first
- Built in already? Look in https://docs.openmers.com/llms-full.txt and tell the person where to switch it on.
- Small app: files that run inside the shop, apart from everything else. Takes most wishes: a page in the admin, pages
  in the shop, a part on every product page, events, schedules, checkout questions and rules, outside services.
- Outside app: your own server with an API key and signed webhooks. For software that exists already, such as an ERP
  or a warehouse, or when other shops and systems share its data. See https://docs.openmers.com/develop/outside-apps
- Provider module: a payment, e-mail or SMS service, in the source code of Openmers. See
  https://docs.openmers.com/develop/modules
A small app cannot take payments, change prices in the cart or add pages to the customer account.

## Make a small app
1. Make one folder. Its name is the key of the app for good: 2 to 40 of a-z, 0-9 and dashes, a letter first.
2. Write app.json, the functions (.js) and the pages (.tsx) as described under Files. There is no build step, no
   package.json and no npm package. Ask only for the permissions the calls need.
3. Check it yourself: every file named in app.json exists, every function named in events, schedules, checkout and
   storefront is listed in functions, admin pages take every control from @openmers/ui and views of the shop from @openmers/shop-ui, every store() call has its permission, and events may come twice.
4. Ask the person to open Settings → Apps, choose "Upload app" and pick the folder. That makes a draft. Problems are
   listed on its page. Correct the files, then "Replace files" on the same page.
5. Ask them to run each function there with input like the real one, and one that changes the shop on a copy of it.
   An event passes { "data": { "order": "ord_..." } }.
6. Only a person can press "Apply". Never say the app is live before they did. To change it later, upload the same
   folder again: that is a draft of the next version. "Versions" goes back to an older one.
Never write a key or password into a file. Name it under services; the person saves it, and code never sees it.
Do not try to upload or apply with an API key: the shop refuses that.

## Reading the reference
It is the text the assistant inside the shop reads. Tools it names, such as storeApps_drafts_try, storeApps_drafts_rehearse,
serviceKeys_request or web_get, belong to that assistant; you use the draft's page as above and your own tools instead.
Fields of every shop call: https://github.com/openmers/openmers/tree/main/packages/contract/src/admin, one file for each
area, so orders.get is in orders.ts. Amounts are whole numbers in the smallest unit of the currency, times are
milliseconds since 1970. Do not guess a field: look it up, or log it in a trial.

## Files (at most 50, 512 KB)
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
icon is the app's sign in the menu, drawn in the shop's own style. glyph: bell, blocks, book, calendar, camera, chart, checklist, clipboard, clock, file, gift, globe, heart, image, key, mail, message, package, percent, phone, pin, qr, shield, sparkles, star, store, tag, ticket, truck, users, wrench. color: orange, red, pink, purple, blue, teal, green, yellow, gray.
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
  one part each at: home, collection, product, cart, checkout, checkoutSummary, order, footer. checkout is below the steps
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
- @editorjs/editorjs: block editor, plain JS: new EditorJS({ holder: element, data, tools })
- @editorjs/header: heading block
- @editorjs/list: list block, checklists too
- @editorjs/quote: quote block
- @editorjs/table: table block
- @editorjs/delimiter: divider block
- @editorjs/image: image block; config.uploader.uploadByFile answers { success: 1, file: { url } }
- recharts: charts as React components
- qrcode.react: QR codes: QRCodeSVG
- nanostores: stores for state that components far apart share: atom, map, computed
- @nanostores/react: useStore($store) for the stores above
A view of the shop is such a component too, but takes its controls from @openmers/shop-ui (and /icons), never @openmers/ui: these are
shadcn/ui parts with shadcn's own props (Button variant="outline" size="sm", Input, Label, NativeSelect, Card, Alert variant="destructive",
Badge, Empty, Skeleton, Spinner ...), and they take the colours, corners and font of the shop's theme by themselves. Style with its tokens
(bg-card, text-muted-foreground, border-border ...), never with fixed colours; plain h2 and p are fine there. A page gets { lang, query }. A part gets { lang, path }, where path is the app's own page, and
of its place: product { id, title }, collection { slug, title }, cart { lines: [{ variant, name, quantity, personalized }] },
order { number }. Name the function of its first data next to its file, e.g. "cart": { "file": "storefront/cart.tsx", "load": "look" }:
it runs while the code is on its way, gets the same props as input, and its answer is the prop `loaded`. That is much
faster than useEffect; in the shop it has to be in storefront.functions, and "page" takes load too. Write its texts in lang. In the shop only: shop.items([variant ids, at most 50]) answers [{ variant, slug, name, options, price,
was, currency, stockBucket, image: { url } }] as this visitor sees them, never take names or prices from anyone else;
shop.addToCart([{ variant, quantity }]) adds to the visitor's cart and answers { added, refused: [variant], cart: path },
only in an app with a cart part; shop.share({ path, text, by: "device" | "whatsapp" | "copy" }) passes a page of the shop
on and answers "shared", "opened", "copied" or "cancelled". The last two work only right after a press. shop.open("/cart") or a link with href="/cart" leads to a page of the shop; links to other sites are dropped. A view is drawn
on the server first and is in the page at once; in the browser its code runs apart from the page: no window, document or
storage, a ref holds no element, event.target has value, checked and name, and new FormData(event.currentTarget) works in
onSubmit. Images: the shop's own (shop.items, shop.upload). Of the libraries only qrcode.react, nanostores, @nanostores/react work there. No heading: the page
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
call, input), shop.service(host, (request) => ({ status, body })), shop.mails() and shop.product.
## How a page is written
- First data comes from "load" as the prop loaded, one function for all of it: useState(loaded), no loading state. After
  a change run that function again in the handler.
- useEffect only for something outside React: a timer, a listener, data only the browser can ask for (shop.items). Never
  to calculate a value (do it while rendering), to answer a press (do it in the handler), to copy a prop into state, to
  reset a form (give it a key) or to tell the parent (call onChange in the same handler).
- One component, one job, one file: the page file puts components together, each part with a name of its own gets a file
  beside it. No component inside another one. Texts and types in their own files.
- No yes/no props that change what a component is (isEditing); make two components that share their parts. children
  instead of renderX props. ref is a normal prop, use(Context) replaces useContext.
- State lives in the lowest component all its readers share. For parts far apart in one page: a nanostores atom in a file
  of its own, read with useStore. A store does not outlive the page and is not shared between the views of an app.
- Calls that do not need each other start together with Promise.all. Copy a list before you sort it (toSorted).
- count > 0 ? <List /> : null, never count && <List />. Keys are ids, not positions.
## Events
order.placed, order.amended, order.fulfilled, order.completed, order.cancelled, fulfillment.shipped, fulfillment.delivered, return.requested, return.approved, return.rejected, refund.settled, refund.failed, review.pending, stock.low
## Shop calls by permission (* changes the shop)
Input and output are those of the agent tool for the same call: load its area to see the fields.
- channels:read: channels.list, channels.get, channels.previewCurrency
- channels:write: channels.update*, channels.changeCurrency*, channels.domains.add*, channels.domains.remove*, channels.domains.setPrimary*
- settings:read: checkout.options.get, checkout.fields.get, telegram.status, whatsapp.status, markets.list, markets.missingTranslations, notifications.list, notifications.templates.get, notifications.preview, redirects.list, redirects.check, shippingMethods.optionsGet, shippingMethods.list, shippingMethods.get, paymentMethods.handlers, paymentMethods.list, paymentMethods.get, tax.external.get, tax.presets.list, returns.settings.get, stock.settings.get, customerEvents.get, carts.reminder.get, reviews.settings.get, wishlist.settings.get, store.texts.list, store.addresses.get, store.lock.get, store.settings.get, backInStock.settings.get, blogComments.settings.get, onboarding.checklist, onboarding.goals, agent.usage.get
- settings:write: checkout.options.update*, checkout.fields.update*, telegram.update*, telegram.sendTest*, telegram.removeChat*, telegram.disconnect*, whatsapp.disconnect*, markets.create*, markets.update*, markets.delete*, notifications.templates.save*, notifications.templates.reset*, notifications.testSend*, notifications.settings.staff*, notifications.settings.update*, redirects.create*, redirects.update*, redirects.delete*, redirects.import*, fieldDefinitions.create*, fieldDefinitions.update*, fieldDefinitions.delete*, fieldDefinitions.order*, shippingMethods.optionsUpdate*, shippingMethods.create*, shippingMethods.update*, shippingMethods.duplicate*, shippingMethods.delete*, shippingMethods.setChannels*, paymentMethods.create*, paymentMethods.update*, paymentMethods.delete*, paymentMethods.setChannels*, tax.external.update*, tax.presets.use*, tax.rates.set*, returns.settings.update*, reports.rebuild*, stock.settings.update*, customerEvents.update*, carts.reminder.update*, documents.templates.create*, documents.templates.update*, documents.templates.delete*, reviews.settings.update*, wishlist.settings.update*, store.texts.save*, store.addresses.update*, store.lock.update*, store.settings.update*, backInStock.settings.update*, blogComments.settings.update*, agent.usage.setLimit*
- customers:read: companies.list, companies.get, companies.forCustomer, automations.list, automations.get, automations.templates, messageTemplates.list, messageTemplates.get, campaigns.list, campaigns.get, campaigns.preview, campaigns.audience, customers.list, customers.get, customers.mergePreview, customers.notes.list, customers.credit.get, customers.tags.list, customers.groups.previewRule, customers.groups.list, customers.groups.smartList, customers.groups.members.list, carts.abandonedList, giftCards.list
- customers:write: companies.create*, companies.update*, companies.addMember*, companies.updateMember*, companies.removeMember*, companies.addAddress*, companies.updateAddress*, companies.removeAddress*, automations.create*, automations.update*, automations.duplicate*, automations.delete*, automations.testSend*, messageTemplates.create*, messageTemplates.update*, messageTemplates.duplicate*, messageTemplates.delete*, whatsapp.submit*, campaigns.create*, campaigns.update*, campaigns.delete*, campaigns.duplicate*, campaigns.queue*, campaigns.stop*, campaigns.testSend*, customers.importCsv*, customers.update*, customers.saveAddress*, customers.deleteAddress*, customers.setMarketing*, customers.setWhatsapp*, customers.setSms*, customers.create*, customers.merge*, customers.anonymize*, customers.clearBounce*, customers.disable*, customers.enable*, customers.setLegalHold*, customers.notes.add*, customers.notes.update*, customers.notes.delete*, customers.notes.pin*, customers.credit.adjust*, customers.tags.add*, customers.tags.remove*, customers.tags.rename*, customers.tags.bulk*, customers.groups.create*, customers.groups.rename*, customers.groups.delete*, customers.groups.smartCreate*, customers.groups.smartUpdate*, customers.groups.smartDelete*, customers.groups.members.add*, customers.groups.members.remove*, carts.remind*, giftCards.create*, giftCards.update*, giftCards.void*
- promotions:read: launches.list, launches.get, offers.kinds, offers.list, offers.get, marketing.report, marketing.get, promotions.list, promotions.get, promotions.codes
- promotions:write: launches.create*, launches.update*, launches.schedule*, launches.unschedule*, launches.end*, launches.delete*, offers.create*, offers.update*, offers.publish*, offers.pause*, offers.duplicate*, offers.delete*, marketing.create*, marketing.update*, marketing.delete*, promotions.create*, promotions.update*, promotions.duplicate*, promotions.delete*, promotions.createCodes*, promotions.deleteCodes*, promotions.setChannels*
- customers:read_pii: customers.contact, customers.exportData
- media:write: media.create*, media.confirm*, media.update*, media.replace*, media.delete*
- media:read: media.list, media.folders, media.usage
- pages:read: menus.list, menus.get, pages.list, pages.legalRoles.get, pages.legalTemplates, pages.policies.list, pages.policies.variables, pages.get, posts.list, posts.get, postTags.list, postTags.get, contentTypes.list, contentEntries.list, contentEntries.get, blogComments.list
- pages:write: menus.set*, menus.duplicate*, menus.delete*, pages.legalRoles.set*, pages.policies.automate*, pages.policies.save*, pages.policies.remove*, pages.create*, pages.update*, pages.duplicate*, pages.delete*, pages.setChannels*, posts.create*, posts.update*, posts.duplicate*, posts.delete*, posts.setChannels*, posts.setTags*, postTags.create*, postTags.update*, postTags.delete*, contentTypes.create*, contentTypes.update*, contentTypes.delete*, contentEntries.create*, contentEntries.update*, contentEntries.delete*, blogComments.moderate*
- products:read: collections.list, collections.get, collections.filterPages, facets.list, facets.get, tax.categories.list, products.labels, products.usedOptions, products.list, products.get, products.related.get, products.media.get, products.digital.list
- products:write: collections.create*, collections.update*, collections.duplicate*, collections.move*, collections.setChannels*, collections.setProducts*, collections.addProducts*, collections.removeProducts*, collections.reorderProducts*, facets.create*, facets.update*, facets.delete*, facets.setChannels*, facets.values.create*, facets.values.update*, facets.values.delete*, facets.values.setChannels*, products.create*, products.setOptions*, products.update*, products.duplicate*, products.variants.create*, products.variants.update*, products.variants.updateMany*, products.variants.setComponents*, products.variants.changeUnitFactor*, products.related.set*, products.media.set*, products.digital.attach*, products.digital.remove*, products.importCsv*, products.createMany*, products.upsertMany*, products.updateMany*
- products:delete: collections.delete*, products.delete*, products.variants.remove*, products.deleteMany*
- orders:read: returns.list, returns.get, orders.list, orders.history, orders.get, orders.steps, orders.notes.list, orders.entitlements.list, orders.searchVariants, draftOrders.list, draftOrders.get, fulfillments.list, documents.get, documents.agreement, documents.batch, documents.pickList, documents.own, documents.templates.list, documents.templates.get, documents.templates.preview, documents.returnLabel, payments.pendingTransfers, payments.methodMismatches
- orders:write: returns.create*, returns.approve*, returns.reject*, returns.receive*, returns.exchange*, returns.setShipment*, orders.setShippingAddress*, orders.hold*, orders.release*, orders.resendMessage*, orders.amendPreview, orders.amend*, orders.transition*, orders.cancel*, orders.notes.add*, orders.notes.edit*, orders.notes.delete*, orders.notes.pin*, orders.tags.add*, orders.tags.remove*, orders.tags.bulk*, orders.createOptions, orders.create*, draftOrders.create*, draftOrders.fromOrder*, draftOrders.update*, draftOrders.delete*, draftOrders.send*, draftOrders.complete*, fulfillments.create*, fulfillments.markShipped*, fulfillments.updateTracking*, fulfillments.markDelivered*, fulfillments.cancel*, fulfillments.shipOrder*, fulfillments.deliverOrder*, payments.capture*, payments.refund*, payments.markPaid*, payments.refundCredit*, payments.confirmTransfer*
- reports:read: reports.overview, reports.topProducts, reports.visits, reports.live, reports.breakdown, reports.searches, reports.profit, reports.lowStock, reports.topCustomers, reports.paymentMethods, reports.newReturning, reports.taxSummary, reports.export*
- stock:read: stock.locations.list, stock.levels.list, stock.levels.get, stock.levels.history, stockOrders.list, stockOrders.get, suppliers.list, backInStock.subscriptions.demand
- stock:write: stock.locations.create*, stock.locations.update*, stock.locations.delete*, stock.levels.adjust*, stock.levels.transfer*, stock.levels.importCsv*, stock.levels.set*, stock.levels.count*, stockOrders.create*, stockOrders.update*, stockOrders.send*, stockOrders.receive*, stockOrders.close*, stockOrders.cancel*, suppliers.create*, suppliers.update*, suppliers.delete*
- prices:read: priceLists.list, priceLists.rates, prices.get, prices.list, prices.noPrice
- prices:write: priceLists.create*, priceLists.update*, priceLists.duplicate*, priceLists.follow*, priceLists.delete*, prices.clear*, prices.importCsv*, prices.set*
- themes:read: themes.state
- themes:write: themes.changeSettings*, themes.saveDraftSettings*, themes.publishSettings*, themes.publishBuild*, themes.rollback*
