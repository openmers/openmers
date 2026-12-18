import { createAdminUser } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { channelId, twoChannels } from "../__testing__/twoChannels"
import { cookieOf, NOW, pair } from "../products/__testing__/harness"

async function setup() {
  const t = await twoChannels()
  // Channel-bound manager holding roles:read/write only on wholesale, plus one extra permission.
  await createAdminUser(t.h.sqlite.write, {
    publicId: "adm_role_mgr",
    email: "role-manager@example.com",
    password: "role-manager-123",
    role: {
      code: "wholesale_roles",
      permissions: ["roles:read", "roles:write", "promotions:read"],
      channelId: channelId(t.h, "chn_wholesale"),
    },
    now: NOW,
  })
  const login = await t.h.call("auth/login", {
    email: "role-manager@example.com",
    password: "role-manager-123",
  })
  const cookie = pair(cookieOf(login))
  const asManager = (path: string, input: unknown, channel: string | null = "wholesale") =>
    t.send(path, input, { cookie, ...(channel ? { "x-openmers-channel": channel } : {}) })
  const audit = (action: string) =>
    t.h.sqlite.write
      .prepare(
        "SELECT action, entity_type, entity_public_id, before, after FROM audit_log WHERE action = ? ORDER BY seq",
      )
      .all(action) as {
      action: string
      entity_type: string
      entity_public_id: string
      before: string | null
      after: string | null
    }[]
  return { ...t, asManager, audit }
}

describe("admin roles routes", () => {
  it("401 unauthenticated, 403 without roles permission, 404 unknown role", async () => {
    const t = await setup()
    for (const [path, input] of [
      ["roles/list", {}],
      ["roles/get", { publicId: "rol_x" }],
      ["roles/permissions", {}],
      ["roles/create", { code: "x", name: "X" }],
      ["roles/setPermissions", { publicId: "rol_x", permissions: [] }],
    ] as const) {
      expect((await t.send(path, input)).status, path).toBe(401)
    }
    expect((await t.asOwner("roles/get", { publicId: "rol_missing" })).status).toBe(404)
    const noPerm = await createAdminUser(t.h.sqlite.write, {
      email: "noperm-role@example.com",
      password: "noperm-role-123",
      now: NOW,
    })
    expect(noPerm.publicId).toMatch(/^adm_/)
    const cookie = pair(
      cookieOf(
        await t.h.call("auth/login", {
          email: "noperm-role@example.com",
          password: "noperm-role-123",
        }),
      ),
    )
    expect((await t.send("roles/list", {}, { cookie })).status).toBe(403)
  })

  it("creates, updates, sets permissions and deletes a role with audit rows", async () => {
    const t = await setup()
    const created = await t.asOwner("roles/create", {
      code: "editor",
      name: "Editor",
      permissions: ["promotions:read", "promotions:read", "promotions:write"],
    })
    expect(created.status).toBe(200)
    const publicId = created.body.publicId as string
    expect(publicId).toMatch(/^rol_/)
    const [createRow] = t.audit("roles:write")
    expect(createRow).toMatchObject({ entity_type: "role", entity_public_id: publicId })
    expect(JSON.parse(createRow?.after ?? "{}")).toMatchObject({
      code: "editor",
      permissions: ["promotions:read", "promotions:write"],
    })

    expect((await t.asOwner("roles/get", { publicId })).body).toMatchObject({
      code: "editor",
      permissions: ["promotions:read", "promotions:write"],
    })
    expect((await t.asOwner("roles/list", {})).body).toEqual(
      expect.arrayContaining([expect.objectContaining({ publicId, code: "editor" })]),
    )
    expect((await t.asOwner("roles/permissions", {})).body).toEqual(
      expect.arrayContaining(["roles:write", "admins:write"]),
    )

    expect(
      (await t.asOwner("roles/update", { publicId, patch: { name: "Catalog editor" } })).status,
    ).toBe(200)
    const cleared = await t.asOwner("roles/setPermissions", {
      publicId,
      permissions: ["promotions:read"],
    })
    expect(cleared.status).toBe(200)
    expect(cleared.body).toMatchObject({ publicId, permissions: ["promotions:read"] })
    expect((await t.asOwner("roles/delete", { publicId })).status).toBe(200)
    expect((await t.asOwner("roles/get", { publicId })).status).toBe(404)
    // update + setPermissions + delete each wrote one audit row.
    expect(t.audit("roles:write")).toHaveLength(4)
    const setRow = t.audit("roles:write").find((r) => r.before !== null)
    expect(JSON.parse(setRow?.before ?? "{}")).toEqual({
      permissions: ["promotions:read", "promotions:write"],
    })
  })

  it("channel-bound manager can write roles only where it holds the changed permissions", async () => {
    const t = await setup()
    const role = await t.asOwner("roles/create", {
      code: "promo",
      name: "Promo",
      permissions: ["promotions:read"],
    })
    const publicId = role.body.publicId as string
    // Create is channel-agnostic, but the manager is allowed (roles:write on wholesale passes the guard).
    expect((await t.asManager("roles/create", { code: "mgr_role", name: "M" })).status).toBe(200)
    // On main the manager has no roles:write at all.
    expect(
      (
        await t.asManager(
          "roles/setPermissions",
          { publicId, permissions: ["promotions:read"] },
          "main",
        )
      ).status,
    ).toBe(403)
    // Assign the role to a wholesale admin, then try to add a permission the manager does not hold.
    const assign = await t.asOwner("admins/assign", {
      adminId: "adm_wholesale",
      roleId: publicId,
      channelId: "chn_wholesale",
    })
    expect(assign.status).toBe(200)
    const before = t.audit("roles:write").length
    expect(
      (await t.asManager("roles/setPermissions", { publicId, permissions: ["promotions:write"] }))
        .status,
    ).toBe(403)
    expect(t.audit("roles:write")).toHaveLength(before)
    // The role is assigned in wholesale only, where the manager holds roles:write, so a rename is in scope.
    expect(
      (await t.asManager("roles/update", { publicId, patch: { name: "Renamed" } })).status,
    ).toBe(200)
    // Changing nothing writes no permission audit row.
    expect(
      (await t.asManager("roles/setPermissions", { publicId, permissions: ["promotions:read"] }))
        .status,
    ).toBe(200)
    expect(t.audit("roles:write")).toHaveLength(before + 1)
  })

  it("rejects system roles and protected SuperAdmin operations with 409", async () => {
    const t = await setup()
    const roles = (await t.asOwner("roles/list", {})).body as { code: string; publicId: string }[]
    const superAdmin = roles.find((r) => r.code === "SuperAdmin")?.publicId as string
    for (const [path, input] of [
      ["roles/update", { publicId: superAdmin, patch: { name: "Root" } }],
      ["roles/delete", { publicId: superAdmin }],
      ["roles/setPermissions", { publicId: superAdmin, permissions: ["promotions:read"] }],
    ] as const) {
      expect((await t.asOwner(path, input)).status, path).toBe(409)
    }
    expect((await t.asOwner("roles/create", { code: "SuperAdmin", name: "S" })).status).toBe(409)
  })
})
