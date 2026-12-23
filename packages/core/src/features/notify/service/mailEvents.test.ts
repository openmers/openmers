import { describe, expect, it } from "vitest"
import { readMailEvents } from "./mailEvents"

const kinds = (body: unknown) => readMailEvents(body).map((e) => `${e.kind} ${e.email}`)

describe("readMailEvents", () => {
  it("reads permanent bounces and complaints of the usual services", () => {
    const resend = (type: string, bounce?: object) => ({
      type,
      data: { to: ["Ada <a@x.test>"], from: "shop@x.test", bounce },
    })
    expect(
      readMailEvents(resend("email.bounced", { type: "Permanent", message: "no such user" })),
    ).toEqual([{ email: "a@x.test", kind: "bounce", reason: "no such user" }])
    expect(kinds(resend("email.complained"))).toEqual(["complaint a@x.test"])
    // Postmark
    expect(kinds({ RecordType: "Bounce", Type: "HardBounce", Email: "a@x.test" })).toEqual([
      "bounce a@x.test",
    ])
    expect(kinds({ RecordType: "SpamComplaint", Email: "a@x.test" })).toEqual([
      "complaint a@x.test",
    ])
    // SendGrid sends a list
    expect(
      kinds([
        { event: "bounce", type: "bounce", email: "a@x.test" },
        { event: "bounce", type: "blocked", email: "b@x.test" },
        { event: "spamreport", email: "c@x.test" },
        { event: "open", email: "d@x.test" },
      ]),
    ).toEqual(["bounce a@x.test", "complaint c@x.test"])
    // Mailgun, Brevo, Mailjet, MailerSend
    const mailgun = (severity: string) => ({
      "event-data": { event: "failed", severity, recipient: "a@x.test" },
    })
    expect(kinds(mailgun("permanent"))).toEqual(["bounce a@x.test"])
    expect(kinds(mailgun("temporary"))).toEqual([])
    expect(kinds({ event: "hard_bounce", email: "a@x.test" })).toEqual(["bounce a@x.test"])
    expect(kinds({ event: "soft_bounce", email: "a@x.test" })).toEqual([])
    expect(kinds({ event: "bounce", hard_bounce: false, email: "a@x.test" })).toEqual([])
    expect(
      kinds({
        type: "activity.hard_bounced",
        data: { email: { recipient: { email: "a@x.test" } } },
      }),
    ).toEqual(["bounce a@x.test"])
  })

  it("leaves temporary failures and foreign bodies out", () => {
    const transient = {
      type: "email.bounced",
      data: { to: "a@x.test", bounce: { type: "Transient" } },
    }
    expect(kinds(transient)).toEqual([])
    for (const body of [null, "x", 3, {}, [null], { type: "email.delivered", to: "a@x.test" }]) {
      expect(readMailEvents(body)).toEqual([])
    }
  })
})
