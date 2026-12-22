# Modules

A module plugs one outside service into a store. The root `store.config.ts` lists the modules a store ships with; nothing in `packages/core` or `apps/` changes when you add or remove one.

```ts
// store.config.ts
export default defineStore({
  payments: [stripe, iyzico],
  email: [resend, smtp],
})
```

Add the package to the root `package.json` too, then rebuild.

## Payment module

Export a `PaymentHandlerDefinition` (see `payment-stripe/src/index.ts`):

| Part       | What it is                                                                                                              |
| ---------- | ----------------------------------------------------------------------------------------------------------------------- |
| `handler`  | The `PaymentHandler`: `createCheckout`, `verifyWebhook`, and where the provider can, `fetchStatus`, `capture`, `refund` |
| `args`     | Zod schema of the settings an admin may edit. No secrets                                                                |
| `form`     | How the admin shows it: label, fields, `credentials`, `webhookEvents`                                                   |
| `hostArgs` | Settings only the server knows, built from the shop's public address                                                    |

Rules the core relies on:

- Amounts are integer minor units. Convert at the edge, and refuse an amount you would have to round.
- `verifyWebhook` returns `null` when the signature is wrong, `{ kind: "ignored" }` for an authentic event that is not about this shop, and otherwise an event with a `reference`. The core then asks `fetchStatus` for the truth.
- `refund` returns `{ ok: false }` only when the provider said no. If the answer was lost, throw: the refund stays `unknown` and is settled later, never sent twice. Pass on `idempotencyKey` if the provider takes one.
- Credentials named in `form.credentials` arrive in the arguments under the same name. Never log them.
- Use `fetch` and Web Crypto only, so the module runs on Node and on Cloudflare Workers.

Add a fake server for the provider to `apps/api/src/shop/checkout/__testing__/providers.ts` and its name to `providerContract.test.ts`. Every payment module has to pass that test.

## E-mail module

Export an `EmailModule` (see `email-resend/src/index.ts`): the environment variable that turns it on, and `create(value)` returning an `EmailProvider`. `send` throws on failure and the message is retried with the same `idempotencyKey`. Exactly one module's variable may be set, together with `OPENMERS_EMAIL_FROM`.

A module that needs Node sockets gives Workers a stand-in through the `workerd` export condition, as `email-smtp` does.

## SMS module

Export an `SmsModule` (see `sms-netgsm/src/index.ts`): like an e-mail module, with `OPENMERS_SMS_FROM` as the sender. Return `{ rejected }` for a number the provider will never deliver to; throw for everything that may work later.
