import { BULLETIN_URL } from "@openmers/core"
import {
  type FakeProvider,
  fakeStripe,
} from "../../../apps/api/src/shop/checkout/__testing__/providers"

const rate = (code: string, lira: number) =>
  `<Currency CurrencyCode="${code}"><Unit>1</Unit><ForexSelling>${lira}</ForexSelling></Currency>`
const RATES = `<Tarih_Date Tarih="11.12.2026">${rate("USD", 50)}${rate("EUR", 54)}</Tarih_Date>`

export type SentMail = { to: string; subject: string; text: string }

/**
 * The outside world of one running shop: a card provider with any number of open payment pages, and
 * a mail service that keeps what it was given and exchange rates that stay as they are. Anything else the shop calls is refused.
 */
export function createOutside() {
  const payments = new Map<string, FakeProvider>()
  const mails = new Map<string, SentMail>()
  let opened = 0

  const provider = (request: { url: string; body: string }): FakeProvider | undefined => {
    if (request.url.endsWith("/v1/checkout/sessions")) {
      const id = String(++opened)
      const created = fakeStripe(Date.now, id)
      payments.set(id, created)
      return created
    }
    const id = /(?:cs|pi)_(\d+)/.exec(request.url + request.body)?.[1]
    return id ? payments.get(id) : undefined
  }

  return {
    async answer(request: Request): Promise<Response> {
      const { url, method } = request
      const body = await request.text()
      if (url === "https://api.resend.com/emails") {
        const key = request.headers.get("idempotency-key") ?? ""
        const mail = JSON.parse(body) as { to: string[]; subject: string; text: string }
        mails.set(key, { to: mail.to[0] ?? "", subject: mail.subject, text: mail.text })
        return Response.json({ id: `mail_${mails.size}` })
      }
      if (url === BULLETIN_URL) return new Response(RATES)
      const known = url.startsWith("https://api.stripe.com/") ? provider({ url, body }) : undefined
      return known
        ? known.fetch(url, { method, body })
        : Response.json(
            { error: { message: `unexpected call: ${method} ${url}` } },
            { status: 404 },
          )
    },
    /** A payment made before this world began: the provider still knows it. */
    remember(reservation: string, amount: number): FakeProvider {
      const id = String(++opened)
      const paid = fakeStripe(Date.now, id)
      Object.assign(paid.state, { reservation, amount, currency: "eur", status: "paid" })
      payments.set(id, paid)
      return paid
    },
    /** The payment page opened for a reservation. */
    payment(reservation: string): FakeProvider {
      const found = [...payments.values()].find((p) => p.state.reservation === reservation)
      if (!found) throw new Error(`no payment page was opened for ${reservation}`)
      return found
    },
    mailsTo: (address: string) => [...mails.values()].filter((mail) => mail.to === address),
  }
}

export type Outside = ReturnType<typeof createOutside>
