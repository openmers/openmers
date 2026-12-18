import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { channelId, twoChannels } from "../__testing__/twoChannels"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"

async function setup() {
  const t = await twoChannels()
  await createAdminUser(t.h.sqlite.write, {
    publicId: "adm_manager",
    email: "manager@example.com",
    password: "manager-123456",
    role: {
      code: "wholesale_admins",
      permissions: ["admins:read", "admins:write", "roles:read", "promotions:read"],
      channelId: channelId(t.h, "chn_wholesale"),
    },
    now: NOW,
  })
  const login = await t.h.call("auth/login", {
    email: "manager@example.com",
    password: "manager-123456",
  })
  const managerCookie = pair(cookieOf(login))
  const asManager = (path: string, input: unknown, channel: string | null = "wholesale") =>
    t.send(path, input, {
      cookie: managerCookie,
      ...(channel ? { "x-openmers-channel": channel } : {}),
    })
  const auditRows = () =>
    t.h.sqlite.write
      .prepare(
        "SELECT action, actor_type, entity_public_id, before, after FROM audit_log WHERE action LIKE 'admins:%' OR action LIKE 'roles:%' ORDER BY seq",
      )
      .all() as {
      action: string
      actor_type: string
      entity_public_id: string
      before: string | null
      after: string | null
    }[]
  return { ...t, asManager, auditRows }
}

describe("admin admins routes", () => {
  it("401 unauthenticated, 403 without permission, 404 on unknown admin", async () => {
    const t = await setup()
    for (const [path, input] of [
      ["admins/list", {}],
      ["admins/get", { publicId: "adm_wholesale" }],
      ["admins/assign", { adminId: "adm_wholesale", roleId: "rol_x", channelId: null }],
      ["admins/setStatus", { adminId: "adm_wholesale", status: "suspended" }],
    ] as const) {
      expect((await t.send(path, input)).status, path).toBe(401)
    }
    expect((await t.asManager("admins/list", {}, "main")).status).toBe(403)
    expect(
      (
        await t.asManager(
          "admins/assign",
          { adminId: "adm_wholesale", roleId: "rol_x", channelId: "chn_wholesale" },
          "main",
        )
      ).status,
    ).toBe(403)
    expect((await t.asOwner("admins/get", { publicId: "adm_missing" })).status).toBe(404)
  })

  it("refuses escalation and channel bypasses; writes one audit row only on a real change", async () => {
    const t = await setup()
    const viewer = await t.asOwner("roles/create", {
      code: "viewer",
      name: "V",
      permissions: ["promotions:read"],
    })
    const writer = await t.asOwner("roles/create", {
      code: "writer",
      name: "W",
      permissions: ["promotions:write"],
    })
    const viewerId = viewer.body.publicId as string
    const writerId = writer.body.publicId as string
    const auditBefore = t.auditRows().length

    // Same permission in its own channel is allowed; other channels, null and stronger roles are refused.
    expect(
      (
        await t.asManager("admins/assign", {
          adminId: "adm_wholesale",
          roleId: viewerId,
          channelId: "chn_wholesale",
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await t.asManager("admins/assign", {
          adminId: "adm_wholesale",
          roleId: viewerId,
          channelId: "chn_main",
        })
      ).status,
    ).toBe(403)
    expect(
      (
        await t.asManager("admins/assign", {
          adminId: "adm_wholesale",
          roleId: viewerId,
          channelId: null,
        })
      ).status,
    ).toBe(403)
    expect(
      (
        await t.asManager("admins/assign", {
          adminId: "adm_wholesale",
          roleId: writerId,
          channelId: "chn_wholesale",
        })
      ).status,
    ).toBe(403)
    // adm_wholesale holds 14 permissions in wholesale; the manager only holds 4, so suspending is refused.
    expect(
      (await t.asManager("admins/setStatus", { adminId: "adm_wholesale", status: "suspended" }))
        .status,
    ).toBe(403)
    expect(
      (await t.asOwner("admins/setStatus", { adminId: "adm_wholesale", status: "suspended" }))
        .status,
    ).toBe(200)
    expect(
      (await t.asManager("admins/setStatus", { adminId: "adm_manager", status: "suspended" }))
        .status,
    ).toBe(403)

    // Re-assigning the same pair is a no-op and writes no extra audit row.
    const afterFirst = t.auditRows()
    expect(afterFirst).toHaveLength(auditBefore + 2)
    const assignRow = afterFirst.find(
      (r) => r.action === "admins:write" && r.after?.includes("assign"),
    )
    expect(assignRow).toMatchObject({ actor_type: "admin", entity_public_id: "adm_wholesale" })
    expect(JSON.parse(assignRow?.after ?? "{}")).toEqual({
      assign: { roleId: viewerId, channelId: "chn_wholesale" },
    })
    const statusRow = afterFirst.find((r) => r.after?.includes("suspended"))
    expect(JSON.parse(statusRow?.before ?? "{}")).toEqual({ status: "active" })
    expect(JSON.parse(statusRow?.after ?? "{}")).toEqual({ status: "suspended" })
    expect(
      (
        await t.asManager("admins/assign", {
          adminId: "adm_wholesale",
          roleId: viewerId,
          channelId: "chn_wholesale",
        })
      ).status,
    ).toBe(200)
    expect(t.auditRows()).toHaveLength(afterFirst.length)

    // Unassigning removes the assignment and audits it.
    expect(
      (
        await t.asManager("admins/unassign", {
          adminId: "adm_wholesale",
          roleId: viewerId,
          channelId: "chn_wholesale",
        })
      ).status,
    ).toBe(200)
    expect(
      (
        await t.asManager("admins/unassign", {
          adminId: "adm_wholesale",
          roleId: viewerId,
          channelId: "chn_wholesale",
        })
      ).status,
    ).toBe(404)
    expect(t.auditRows()).toHaveLength(afterFirst.length + 1)
  })
})
