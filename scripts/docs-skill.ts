/** Head of `docs.openmers.com/skills.md`; the reference below it is the one the shop's own assistant reads. */
export const SKILL = `---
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
milliseconds since 1970. Do not guess a field: look it up, or log it in a trial.`
