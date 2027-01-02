import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { NOTIFICATION_LABELS } from "./notificationTypes"

afterEach(() => vi.unstubAllGlobals())

const langs = ["en", "tr"] as const

type Summary = { name: string; from: string; host: string }
type Service = { active: Summary | null; tried: Summary | null }

const list = (emailConfigured: boolean, smsConfigured = true) => ({
  emailConfigured,
  sender: emailConfigured ? "shop@example.test" : null,
  smsConfigured,
  service: { active: null, tried: null } as Service,
  sms: (["order_placed", "order_shipped", "order_delivered"] as const).map((type) => ({
    type,
    enabled: true,
    sample: { en: `${type} text`, tr: `${type} metni` },
  })),
  items: Object.keys(NOTIFICATION_LABELS).flatMap((type) =>
    langs.map((lang) => ({
      type,
      lang,
      channel: "email" as const,
      enabled: true,
      templateStored: lang === "tr",
    })),
  ),
})

const template = (input: { type: string; lang: string }) => ({
  subject: `${input.type} ${input.lang} subject`,
  html: `<p>${input.type} ${input.lang}</p>`,
  default: { subject: "Default", html: "<p>Default</p>" },
  customized: input.lang === "tr",
  variables: ["customerName", "orderNumber"],
})

const base = {
  "admin.me": me(["settings:read", "settings:write"]),
  "admin.notifications.list": () => list(true),
  "admin.notifications.templates.get": (input: unknown) =>
    template(input as { type: string; lang: string }),
  "admin.notifications.preview": (input: unknown) => {
    const { type, lang } = input as { type: string; lang: string }
    return { subject: `${type} ${lang}`, html: `<p>Body ${lang}</p>` }
  },
  "admin.notifications.settings.update": (input: unknown) => ({
    enabled: (input as { enabled: boolean }).enabled,
  }),
  "admin.notifications.templates.save": () => ({ ok: true }),
  "admin.notifications.templates.reset": () => ({ ok: true }),
  "admin.notifications.service.events": () => ({ url: "https://shop.test/hooks/email/k1" }),
  "admin.notifications.testSend": () => ({ status: "sent" as const }),
}

describe("Notifications settings", () => {
  it("shows the address a mail service reports dead addresses to", async () => {
    mockApi({ ...base, "admin.me": me(["settings:read", "apps:write"]) })
    renderApp("/settings/notifications?embedded=1")
    expect(await screen.findByText("https://shop.test/hooks/email/k1")).toBeInTheDocument()
  })

  it("shows the sender and opens the mails to customers and to staff", async () => {
    mockApi(base)
    const user = userEvent.setup()
    renderApp("/settings/notifications?embedded=1")
    expect(await screen.findByText("shop@example.test")).toBeInTheDocument()
    await user.click(screen.getByRole("link", { name: "Customer notifications" }))
    await user.click(await screen.findByRole("link", { name: "Order placed" }))
    expect(await screen.findByRole("heading", { level: 1, name: "Order placed" })).toBeVisible()
  })

  it("lists the mails to staff with the addresses that get them", async () => {
    mockApi({ ...base, "admin.notifications.list": () => ({ ...list(true), staffEmails: [] }) })
    renderApp("/settings/notifications/staff?embedded=1")
    expect(await screen.findByLabelText("Staff who get new order mails")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Low stock" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Order placed" })).not.toBeInTheDocument()
  })

  it("turns a mail off without opening it; one with no other way through has no switch", async () => {
    const api = mockApi(base)
    const user = userEvent.setup()
    renderApp("/settings/notifications/customer?embedded=1")

    await user.click(await screen.findByRole("switch", { name: "Enable Order placed" }))
    await waitFor(() =>
      expect(api.callsTo("admin.notifications.settings.update")[0]?.input).toEqual({
        type: "order_placed",
        enabled: false,
      }),
    )
    expect(screen.getByRole("link", { name: "Password reset" })).toBeInTheDocument()
    expect(screen.queryByRole("switch", { name: "Enable Password reset" })).not.toBeInTheDocument()
  })

  it("switches to the service that was tried, exactly as shown", async () => {
    const tried = { name: "Relay", from: "shop@example.test", host: "api.relay.test" }
    const api = mockApi({
      ...base,
      "admin.me": me(["settings:read", "settings:write", "apps:write"]),
      "admin.notifications.list": () => ({ ...list(true), service: { active: null, tried } }),
      "admin.notifications.service.use": () => ({ ok: true }),
    })
    renderApp("/settings/notifications?embedded=1")
    await userEvent.click(
      await screen.findByRole("button", { name: "Send all e-mail through Relay" }),
    )
    await waitFor(() =>
      expect(api.callsTo("admin.notifications.service.use")[0]?.input).toEqual(tried),
    )
  })

  it("shows the mail in the shop's main language, then in another one", async () => {
    mockApi(base)
    const user = userEvent.setup()
    renderApp("/settings/notifications/customer/order_placed?embedded=1")

    const frame = await screen.findByTitle("Template preview")
    expect(frame).toHaveAttribute("sandbox", "")
    expect(frame).toHaveAttribute("srcdoc", "<p>Body en</p>")
    await user.click(screen.getByRole("combobox", { name: "Template language" }))
    await user.click(await screen.findByRole("option", { name: "Turkish" }))
    await waitFor(() =>
      expect(screen.getByTitle("Template preview")).toHaveAttribute("srcdoc", "<p>Body tr</p>"),
    )
  })

  it("saves the edited text of the chosen language and keeps it while switching", async () => {
    const api = mockApi(base)
    const user = userEvent.setup()
    renderApp("/settings/notifications/customer/order_placed?embedded=1")

    await user.click(await screen.findByRole("tab", { name: "Code" }))
    const subject = await screen.findByLabelText("Subject (EN)")
    expect(subject).toHaveAttribute("maxLength", "100000")
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled()
    await user.clear(subject)
    await user.type(subject, "Welcome aboard")
    for (const name of ["Turkish", "English"]) {
      await user.click(screen.getByRole("combobox", { name: "Template language" }))
      await user.click(await screen.findByRole("option", { name }))
    }
    expect(await screen.findByLabelText("Subject (EN)")).toHaveValue("Welcome aboard")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.notifications.templates.save")[0]?.input).toEqual({
        type: "order_placed",
        lang: "en",
        subject: "Welcome aboard",
        html: "<p>order_placed en</p>",
      }),
    )
  })

  it("changes one sentence without touching the code of the mail", async () => {
    const api = mockApi(base)
    const user = userEvent.setup()
    renderApp("/settings/notifications/customer/order_placed?embedded=1")

    const words = await screen.findByRole("textbox", { name: "Text 1" })
    await user.clear(words)
    await user.type(words, "Ships <soon>")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(api.callsTo("admin.notifications.templates.save")[0]?.input).toMatchObject({
        html: "<p>Ships &lt;soon&gt;</p>",
      }),
    )
  })

  it("asks before unsaved edits are left behind", async () => {
    mockApi(base)
    const user = userEvent.setup()
    const { router } = renderApp("/settings/notifications/customer/order_placed?embedded=1")

    await user.click(await screen.findByRole("tab", { name: "Code" }))
    await user.type(await screen.findByLabelText("Subject (EN)"), "!")
    void router.navigate({ to: "/settings/notifications" })
    const dialog = within(await screen.findByRole("alertdialog"))
    await user.click(dialog.getByRole("button", { name: "Cancel" }))
    expect(screen.getByLabelText("Subject (EN)")).toBeInTheDocument()
    void router.navigate({ to: "/settings/notifications" })
    const again = within(await screen.findByRole("alertdialog"))
    await user.click(again.getByRole("button", { name: "Discard" }))
    expect(await screen.findByRole("link", { name: "Staff notifications" })).toBeInTheDocument()
  })

  it("turns one SMS off and says when SMS is not set up", async () => {
    const api = mockApi({ ...base, "admin.notifications.list": () => list(true, false) })
    const user = userEvent.setup()
    renderApp("/settings/notifications/customer/order_shipped?embedded=1")

    await user.click(await screen.findByRole("switch", { name: "Send SMS: Order shipped" }))
    await waitFor(() =>
      expect(api.callsTo("admin.notifications.settings.update")[0]?.input).toEqual({
        type: "order_shipped",
        enabled: false,
        channel: "sms",
      }),
    )
    expect(screen.getByText(/SMS is not set up/)).toBeInTheDocument()
  })

  it("warns when no e-mail provider is configured", async () => {
    mockApi({ ...base, "admin.notifications.list": () => list(false) })
    renderApp("/settings/notifications?embedded=1")

    expect(await screen.findByText(/E-mail is not set up/)).toBeInTheDocument()
  })

  it("does not offer editing without settings:write", async () => {
    mockApi({ ...base, "admin.me": me(["settings:read"]) })
    renderApp("/settings/notifications/customer/order_placed?embedded=1")

    await screen.findByTitle("Template preview")
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Send test to me" })).not.toBeInTheDocument()
  })

  it("says so when there is no such mail", async () => {
    mockApi(base)
    renderApp("/settings/notifications/customer/nothing?embedded=1")
    expect(await screen.findByText(/not found/i)).toBeInTheDocument()
  })
})
