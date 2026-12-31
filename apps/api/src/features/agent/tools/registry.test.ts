import { admin, RpcError } from "@openmers/contract"
import { AGENT_TEMPLATES, AGENT_TOOL_NAMES } from "@openmers/core"
import { describe, expect, it, vi } from "vitest"
import { agentTools, runTool } from "./registry"
import { EXPECTED_TOOL_NAMES } from "./registry.names"

const tools = agentTools(admin)
describe("agent tool registry", () => {
  it("exposes read, write and risky tools generated from the contract", () => {
    expect(tools.map((t) => t.name)).toEqual(EXPECTED_TOOL_NAMES)
    expect(tools.filter((t) => t.risk === "write")).toHaveLength(195)
    const risky = (risk: string) => tools.filter((t) => t.risk === risk).map((t) => t.name)
    expect({ destructive: risky("destructive"), money: risky("money") }).toEqual({
      destructive: [
        "agent_memory_create",
        "agent_memory_delete",
        "agent_memory_update",
        "agents_create",
        "agents_delete",
        "agents_update",
        "apiKeys_revoke",
        "apps_installPrivate",
        "apps_uninstall",
        "automations_delete",
        "automations_update",
        "campaigns_delete",
        "campaigns_queue",
        "channels_changeCurrency",
        "channels_domains_remove",
        "collections_delete",
        "collections_remove_products",
        "collections_set_channels",
        "collections_set_products",
        "companies_removeAddress",
        "companies_removeMember",
        "contentEntries_delete",
        "contentTypes_delete",
        "customerEvents_update",
        "customers_anonymize",
        "customers_deleteAddress",
        "customers_groups_delete",
        "customers_groups_smartDelete",
        "customers_merge",
        "documents_templates_delete",
        "draftOrders_delete",
        "draftOrders_send",
        "facets_delete",
        "facets_set_channels",
        "facets_values_delete",
        "facets_values_set_channels",
        "fieldDefinitions_delete",
        "gift_cards_void",
        "launches_delete",
        "launches_end",
        "launches_schedule",
        "launches_update",
        "marketing_delete",
        "markets_delete",
        "media_delete",
        "media_replace",
        "menus_delete",
        "messageTemplates_delete",
        "notifications_service_stop",
        "notifications_service_use",
        "notifications_settings_staff",
        "offers_delete",
        "offers_publish",
        "outbox_requeue",
        "pages_delete",
        "pages_policies_automate",
        "pages_policies_remove",
        "pages_policies_save",
        "pages_set_channels",
        "payment_methods_delete",
        "payment_methods_set_channels",
        "posts_delete",
        "posts_set_channels",
        "posts_set_tags",
        "postTags_delete",
        "priceLists_delete",
        "priceLists_follow",
        "prices_clear",
        "prices_importCsv",
        "prices_set",
        "products_delete",
        "products_deleteMany",
        "products_digital_remove",
        "products_variants_changeUnitFactor",
        "products_variants_remove",
        "promotions_delete",
        "promotions_delete_codes",
        "promotions_set_channels",
        "redirects_delete",
        "serviceKeys_remove",
        "shipping_methods_delete",
        "shipping_methods_set_channels",
        "stock_locations_delete",
        "stockOrders_cancel",
        "stockOrders_close",
        "store_addresses_update",
        "store_lock_update",
        "storeApps_setEnabled",
        "suppliers_delete",
        "telegram_disconnect",
        "telegram_removeChat",
        "themes_publishBuild",
        "themes_publishSettings",
        "themes_rollback",
        "whatsapp_disconnect",
      ],
      money: [
        "agent_usage_set_limit",
        "customers_credit_adjust",
        "gift_cards_create",
        "orders_amend",
        "orders_cancel",
        "payments_capture",
        "payments_confirmTransfer",
        "payments_markPaid",
        "payments_refund",
        "payments_refundCredit",
        "returns_create",
        "returns_exchange",
        "returns_receive",
        "tax_presets_use",
        "tax_rates_set",
      ],
    })
    const params = JSON.stringify(tools.map((t) => t.def.function.parameters))
    expect(params).not.toMatch(/minLength|maxLength|minItems|maxItems/)
  })
  it("agent templates only use tools present in the agent tool registry", () => {
    const names = new Set(tools.map((tool) => tool.name))
    for (const template of AGENT_TEMPLATES) {
      for (const name of template.allowedTools) {
        expect(names.has(name), `${template.key}: ${name}`).toBe(true)
      }
    }
    expect([...AGENT_TOOL_NAMES].sort()).toEqual([...EXPECTED_TOOL_NAMES].sort())
  })
  it("exposes the procedure input fields to the model", () => {
    const create = tools.find((t) => t.name === "products_create")
    const params = JSON.stringify(create?.def.function.parameters)
    expect(params).toContain('"translations"')
    expect(params).toContain('"variants"')
    for (const name of ["customers_groups_smartCreate", "customers_groups_smartUpdate"]) {
      const tool = tools.find((t) => t.name === name)
      expect(JSON.stringify(tool?.def.function.parameters)).toContain('"description"')
    }
    const channelsUpdate = tools.find((t) => t.name === "channels_update")
    expect(JSON.stringify(channelsUpdate?.def.function.parameters)).toContain('"statementName"')
  })
  it("names the failing fields of a validation error", async () => {
    const invoke = async () => {
      throw new RpcError("BAD_REQUEST", {
        message: "Input validation failed",
        cause: { issues: [{ path: ["variants", 0, "sku"], message: "Required" }] },
      })
    }
    const result = await runTool(tools, invoke, "products_list", "{}")
    expect(result.content).toContain("variants.0.sku: Required")
  })
  it("keeps a domain error code in the tool result", async () => {
    const invoke = async () => {
      throw new RpcError("ENTITLEMENT_EXCEEDED", {
        message: "entitlement exceeded: orders.monthly",
      })
    }
    const result = await runTool(tools, invoke, "products_list", "{}")
    expect(result.ok).toBe(false)
    expect(JSON.parse(result.content)).toEqual({
      error: { code: "ENTITLEMENT_EXCEEDED", message: "entitlement exceeded: orders.monthly" },
    })
  })

  it("redacts secret-looking values from a tool result", async () => {
    const invoke = async () => ({ note: "key sk-abcdefghijklmnop1234 here" })
    const result = await runTool(tools, invoke, "products_list", "{}")
    expect(result.content).not.toContain("sk-abcdefghijklmnop1234")
    expect(result.content).toContain("[redacted]")
  })

  it("shows one record whole but shortens lists", async () => {
    const body = "x".repeat(5000)
    const invoke = async () => ({ items: [{ bodyMd: body }] })
    expect((await runTool(tools, invoke, "pages_get", '{"publicId":"p"}')).content).toContain(body)
    const list = await runTool(tools, invoke, "pages_list", "{}")
    expect(list.content).toContain("… [cut]")
    expect(list.content).not.toContain(body)
  })

  it("refuses to save a shortened text", async () => {
    const invoke = vi.fn(async () => ({}))
    const args = JSON.stringify({ publicId: "p", translations: [{ bodyMd: "Intro… [cut]" }] })
    const result = await runTool(tools, invoke, "pages_update", args)
    expect(result.summary).toBe("error: INVALID_INPUT")
    expect(invoke).not.toHaveBeenCalled()
  })
})
