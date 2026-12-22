import { toast } from "@openmers/ui"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { $channel } from "../../lib/channel"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"
import { handlers as handlerDefs } from "./__testing__/handlers"

afterEach(() => {
  vi.unstubAllGlobals()
  toast.dismiss()
  $channel.set("")
})

const stripe = {
  code: "card",
  name: "Card",
  position: 0,
  handlerCode: "stripe",
  handlerArgs: { mode: "sandbox", capture: "automatic", timeoutMs: 20000 },
  checkerCode: null,
  checkerArgs: null,
  enabled: false,
  channelIds: [],
  createdAt: 0,
  updatedAt: 0,
}

function open(vaultReady = true) {
  const api = mockApi({
    "admin.me": me(["settings:read", "settings:write"]),
    "admin.paymentMethods.handlers": () => handlerDefs,
    "admin.paymentMethods.get": () => stripe,
    "admin.paymentMethods.update": () => ({ ok: true, code: "card" }),
    "admin.paymentCredentials.get": () => ({
      vaultReady,
      fields: [
        { name: "secretKey", isSet: true },
        { name: "webhookSecret", isSet: false },
      ],
    }),
    "admin.paymentCredentials.set": () => ({ ok: true }),
  })
  renderApp("/settings/payments/card?embedded=1")
  return { api, user: userEvent.setup() }
}

describe("payment provider keys", () => {
  it("shows which keys are missing, saves one and empties the field", async () => {
    const { api, user } = open()
    expect(await screen.findByText("Saved")).toBeInTheDocument()
    expect(screen.getByText("Missing")).toBeInTheDocument()
    expect(screen.getByText(/\/hooks\/payments\/card$/)).toBeInTheDocument()

    const field = screen.getByLabelText("Webhook signing secret")
    expect(field).toHaveAttribute("type", "password")
    await user.type(field, "test-secret")
    await user.click(screen.getByRole("button", { name: "Save webhook signing secret" }))
    await waitFor(() => expect(field).toHaveValue(""))
    expect(api.callsTo("admin.paymentCredentials.set")[0]?.input).toEqual({
      handlerCode: "stripe",
      name: "webhookSecret",
      value: "test-secret",
    })
  })

  it("explains why keys cannot be stored without an encryption key", async () => {
    open(false)
    expect(await screen.findByText(/OPENMERS_KEK is not set/)).toBeInTheDocument()
    expect(screen.getByLabelText("Secret key")).toBeDisabled()
  })

  it("keeps settings the form does not show when the method is saved", async () => {
    const { api, user } = open()
    await screen.findByText("Missing")
    await user.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() => expect(api.callsTo("admin.paymentMethods.update")).toHaveLength(1))
    expect(api.callsTo("admin.paymentMethods.update")[0]?.input).toMatchObject({
      patch: { handlerArgs: { mode: "sandbox", capture: "automatic", timeoutMs: 20000 } },
    })
  })
})
