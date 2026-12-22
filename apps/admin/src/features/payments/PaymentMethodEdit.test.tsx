import { toast } from "@openmers/ui"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { $channel } from "../../lib/channel"
import { ApiFail, me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { handlers as handlerDefs } from "./__testing__/handlers"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
  $channel.set("")
})

const method = () => ({
  code: "bankTransfer",
  name: "Bank transfer",
  position: 0,
  handlerCode: "bankTransfer",
  handlerArgs: {
    accountName: "Ada Lovelace",
    iban: "TR000000000000000000000000",
    expiresInHours: 48,
  },
  checkerCode: null,
  checkerArgs: null,
  enabled: true,
  channelIds: ["chn_main"],
  createdAt: 0,
  updatedAt: 0,
})

const channels = () => [
  { id: "chn_main", code: "main", defaultCurrency: "USD", defaultLang: "en", isDefault: true },
  {
    id: "chn_other",
    code: "other",
    defaultCurrency: "EUR",
    defaultLang: "de",
    isDefault: false,
  },
]

const WRITE = ["settings:read", "settings:write", "channels:read"]

function openCreate(handlers: Record<string, (input: unknown) => unknown>) {
  const api = mockApi({
    "admin.me": me(WRITE),
    "admin.paymentMethods.handlers": () => handlerDefs,
    "admin.channels.list": channels,
    ...handlers,
  })
  renderApp("/settings/payments/new?embedded=1")
  return { api, user: userEvent.setup() }
}

function openEdit(permissions: string[], handlers: Record<string, (input: unknown) => unknown>) {
  const api = mockApi({
    "admin.me": me(permissions),
    "admin.paymentMethods.handlers": () => handlerDefs,
    "admin.channels.list": channels,
    ...handlers,
  })
  renderApp("/settings/payments/bankTransfer?embedded=1")
  return { api, user: userEvent.setup() }
}

describe("PaymentMethodCreate", () => {
  it("submits the handler args disabled and assigns the selected channel", async () => {
    const { api, user } = openCreate({
      "admin.paymentMethods.create": () => ({ ok: true, code: "bankTransfer" }),
      "admin.paymentMethods.setChannels": () => ({
        ok: true,
        code: "bankTransfer",
        channelIds: [],
      }),
      "admin.paymentMethods.get": () => method(),
    })

    await user.type(await screen.findByLabelText("Name"), "Bank")
    await user.type(await screen.findByLabelText("Code"), "bankTransfer")
    await user.type(await screen.findByLabelText("Account name"), "Ada Lovelace")
    await user.type(await screen.findByLabelText("IBAN"), "TR000000000000000000000000")
    const main = await screen.findByRole("checkbox", { name: "main" })
    await waitFor(() => expect(main).toBeChecked())
    await user.click(screen.getByRole("checkbox", { name: "other" }))
    await user.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() => expect(api.callsTo("admin.paymentMethods.create")).toHaveLength(1))
    const input = api.callsTo("admin.paymentMethods.create")[0]?.input
    expect(input).toMatchObject({
      code: "bankTransfer",
      name: "Bank",
      enabled: false,
      handlerCode: "bankTransfer",
      handlerArgs: {
        accountName: "Ada Lovelace",
        iban: "TR000000000000000000000000",
        expiresInHours: 72,
      },
    })
    expect(input).not.toHaveProperty("checkerCode")
    expect(input).not.toHaveProperty("checkerArgs")
    await waitFor(() =>
      expect(api.callsTo("admin.paymentMethods.setChannels")[0]?.input).toEqual({
        code: "bankTransfer",
        channelIds: ["chn_main", "chn_other"],
      }),
    )
  })

  it("shows an error and disables Create when the channels query fails", async () => {
    mockApi({
      "admin.me": me(WRITE),
      "admin.paymentMethods.handlers": () => handlerDefs,
      "admin.channels.list": () => {
        throw new ApiFail("FORBIDDEN", 403)
      },
    })
    renderApp("/settings/payments/new?embedded=1")

    expect(
      await screen.findByText("You do not have permission for this action."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled()
  })

  it("makes the code from the name when it is left empty", async () => {
    const { api, user } = openCreate({ "admin.paymentMethods.create": () => ({ ok: true }) })
    await user.type(await screen.findByLabelText("Name"), "Kapıda Ödeme (Nakit)")
    await user.type(screen.getByLabelText("Account name"), "Ada")
    await user.type(await screen.findByLabelText("IBAN"), "TR000000000000000000000000")
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "main" })).toBeChecked())
    await user.click(screen.getByRole("button", { name: "Create" }))
    await waitFor(() =>
      expect(api.callsTo("admin.paymentMethods.create")[0]?.input).toMatchObject({
        code: "kapida-odeme-nakit",
      }),
    )
  })

  it("rejects the reserved code `new`", async () => {
    const { api, user } = openCreate({
      "admin.paymentMethods.create": () => ({ ok: true, code: "x" }),
    })

    await user.type(await screen.findByLabelText("Name"), "Bank")
    await user.type(await screen.findByLabelText("Code"), "new")
    await user.type(await screen.findByLabelText("Account name"), "Ada Lovelace")
    await user.type(await screen.findByLabelText("IBAN"), "TR000000000000000000000000")
    await user.click(screen.getByRole("button", { name: "Create" }))

    expect(await screen.findByText("The code `new` is reserved.")).toBeInTheDocument()
    expect(api.callsTo("admin.paymentMethods.create")).toHaveLength(0)
  })
})

describe("PaymentMethodEdit", () => {
  it("saves the patch without checker fields and replaces the channel set", async () => {
    const { api, user } = openEdit(WRITE, {
      "admin.paymentMethods.get": () => method(),
      "admin.paymentMethods.update": () => ({ ok: true, code: "bankTransfer" }),
      "admin.paymentMethods.setChannels": () => ({
        ok: true,
        code: "bankTransfer",
        channelIds: ["chn_main", "chn_other"],
      }),
    })

    expect(await screen.findByLabelText("Code")).toBeDisabled()
    const accountName = await screen.findByLabelText("Account name")
    await user.clear(accountName)
    await user.type(accountName, "Grace Hopper")
    await user.click(screen.getByLabelText("Enabled"))
    await user.click(await screen.findByRole("checkbox", { name: "other" }))
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(await screen.findByText("Payment method saved")).toBeInTheDocument()
    const input = api.callsTo("admin.paymentMethods.update")[0]?.input as {
      code: string
      patch: Record<string, unknown>
    }
    expect(input).toMatchObject({
      code: "bankTransfer",
      patch: {
        name: "Bank transfer",
        position: 0,
        enabled: false,
        handlerCode: "bankTransfer",
        handlerArgs: {
          accountName: "Grace Hopper",
          iban: "TR000000000000000000000000",
          expiresInHours: 48,
        },
      },
    })
    expect(input.patch).not.toHaveProperty("checkerCode")
    expect(input.patch).not.toHaveProperty("checkerArgs")
    expect(api.callsTo("admin.paymentMethods.setChannels")[0]?.input).toEqual({
      code: "bankTransfer",
      channelIds: ["chn_main", "chn_other"],
    })
  })

  it("leaves an unknown stored handler and its arguments untouched", async () => {
    const { api, user } = openEdit(WRITE, {
      "admin.paymentMethods.get": () => ({
        ...method(),
        handlerCode: "customGateway",
        handlerArgs: { apiKey: "sk_live_secret" },
      }),
      "admin.paymentMethods.update": () => ({ ok: true, code: "bankTransfer" }),
    })

    expect(await screen.findByText(/not installed/)).toBeInTheDocument()
    expect(screen.queryByLabelText("API key")).not.toBeInTheDocument()
    await user.click(await screen.findByRole("button", { name: "Save" }))

    expect(await screen.findByText("Payment method saved")).toBeInTheDocument()
    const patch = (
      api.callsTo("admin.paymentMethods.update")[0] as {
        input: { patch: Record<string, unknown> }
      }
    ).input.patch
    expect(patch).not.toHaveProperty("handlerCode")
    expect(patch).not.toHaveProperty("handlerArgs")
    expect(JSON.stringify(patch)).not.toContain("sk_live_secret")
  })

  it("does not call setChannels when the channel set is unchanged", async () => {
    const { api, user } = openEdit(WRITE, {
      "admin.paymentMethods.get": () => method(),
      "admin.paymentMethods.update": () => ({ ok: true, code: "bankTransfer" }),
    })

    await user.click(await screen.findByRole("button", { name: "Save" }))
    expect(await screen.findByText("Payment method saved")).toBeInTheDocument()
    expect(api.callsTo("admin.paymentMethods.setChannels")).toHaveLength(0)
  })

  it("hides write controls without settings:write", async () => {
    openEdit(["settings:read"], { "admin.paymentMethods.get": () => method() })

    expect(await screen.findByLabelText("Name")).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument()
  })
})
