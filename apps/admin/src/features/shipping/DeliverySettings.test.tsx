import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { me, mockApi } from "../../test/http"
import { renderApp } from "../../test/renderApp"

afterEach(() => vi.unstubAllGlobals())

const estimates = { enabled: false, handlingDays: 1, cutoffHour: 24, workDays: [1, 2], transit: {} }
const rule = (id: string) => ({
  id,
  name: `Rule ${id}`,
  enabled: true,
  action: "hide",
  methods: ["shm_1"],
  when: { minOrder: 1_000 },
})

function setup(rules: unknown[]) {
  let settings = { packageWeight: 0, sameCountryFirst: false, rules, estimates }
  return mockApi({
    "admin.me": me(["settings:read", "settings:write"]),
    "admin.shippingMethods.optionsGet": () => settings,
    "admin.shippingMethods.optionsUpdate": (input) => {
      settings = { ...settings, ...(input as object) }
      return settings
    },
    "admin.shippingMethods.list": () => ({
      items: [
        { publicId: "shm_1", name: "Express", calculatorCode: "flat", zoneId: null },
        { publicId: "shm_2", name: "Pickup", calculatorCode: "flat", zoneId: null },
      ],
      nextCursor: null,
    }),
  })
}
type Api = ReturnType<typeof setup>
const saved = (api: Api) => api.callsTo("admin.shippingMethods.optionsUpdate").at(-1)?.input

describe("delivery rules", () => {
  it("creates a rename rule after asking for what is missing", async () => {
    const api = setup([rule("a")])
    renderApp("/settings/shipping/rules/new")
    await userEvent.type(await screen.findByLabelText("Name"), "Winter")
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("Choose a shipping method.")).toBeInTheDocument()
    await userEvent.click(await screen.findByLabelText("Express"))
    await userEvent.type(screen.getByLabelText("Postal codes"), "341*, 06100")
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(saved(api)).toEqual({
        rules: [
          rule("a"),
          {
            id: expect.any(String),
            name: "Winter",
            enabled: true,
            action: "hide",
            methods: ["shm_1"],
            when: { postalCodes: ["341*", "06100"] },
          },
        ],
      }),
    )
  })

  it("moves and switches the rules from the list", async () => {
    const api = setup([rule("a"), rule("b")])
    renderApp("/settings/shipping")
    const list = await screen.findByRole("list", { name: "Delivery rules" })
    await userEvent.click(within(list).getByRole("button", { name: "Move Rule b up" }))
    await waitFor(() => expect(saved(api)).toEqual({ rules: [rule("b"), rule("a")] }))
    await userEvent.click(within(list).getByRole("switch", { name: "Rule a" }))
    await waitFor(() =>
      expect(saved(api)).toEqual({ rules: [rule("b"), { ...rule("a"), enabled: false }] }),
    )
  })
})

describe("delivery estimates", () => {
  it("saves the times of the methods that have one", async () => {
    const api = setup([])
    renderApp("/settings/shipping/estimates")
    await userEvent.click(await screen.findByRole("switch", { name: "Show the dates at checkout" }))
    await userEvent.type(await screen.findByLabelText("Express: shortest"), "3")
    await userEvent.type(screen.getByLabelText("Express: longest"), "1")
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("The shortest time is above the longest.")).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText("Express: longest"))
    await userEvent.click(screen.getByRole("button", { name: "Save" }))
    await waitFor(() =>
      expect(saved(api)).toEqual({
        estimates: { ...estimates, enabled: true, transit: { shm_1: { min: 3, max: 3 } } },
      }),
    )
  })
})
