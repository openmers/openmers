import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { accessHarness } from "./__testing__/harness"
import { getAdmin, listAdmins } from "./adminQueries"
import { unassignRole } from "./assignments"
import { setAdminStatus } from "./setAdminStatus"

const SUPER = { roleCode: "SuperAdmin", channelId: null, permissions: [] }

describeOnTargets("last active SuperAdmin", (getDb) => {
  /** The owner (id 1) plus a second SuperAdmin `b`; `status` sets `b`'s status. */
  const setup = async (status: "active" | "suspended" | "invited" = "active") => {
    const s = await accessHarness(getDb())
    const b = await s.seedAdmin("b@example.com")
    s.db
      .prepare(
        `INSERT INTO admin_role_assignments (admin_user_id, role_id, channel_id, created_at)
         SELECT ?, id, NULL, 0 FROM roles WHERE code = 'SuperAdmin'`,
      )
      .run(b.id)
    s.db.prepare("UPDATE admin_users SET status = ? WHERE id = ?").run(status, b.id)
    const owner = (await listAdmins(s.p)).find((a) => a.email === "owner@example.com")
    if (!owner) throw new Error("owner missing")
    const bCtx = s.ctxFor(b.id, [SUPER])
    return { s, b, owner, bCtx }
  }

  it("suspending a SuperAdmin works while another active one remains", async () => {
    const { s, b } = await setup()
    await setAdminStatus(s.owner, { adminId: b.publicId, status: "suspended" })
    expect((await getAdmin(s.p, b.publicId))?.status).toBe("suspended")
  })

  it("refuses suspending the second SuperAdmin after the first is suspended", async () => {
    const { s, b, owner, bCtx } = await setup()
    await setAdminStatus(bCtx, { adminId: owner.publicId, status: "suspended" })
    // The owner's ctx is stale, as in two concurrent requests that both passed the self check.
    await expect(
      setAdminStatus(s.owner, { adminId: b.publicId, status: "suspended" }),
    ).rejects.toMatchObject({ code: "LAST_SUPERADMIN" })
    expect((await getAdmin(s.p, b.publicId))?.status).toBe("active")
    expect(s.sessionVersion(b.id)).toBe(0)
    expect(s.count("audit_log", "action = 'admins:write'")).toBe(1)
  })

  for (const status of ["suspended", "invited"] as const) {
    it(`a ${status} SuperAdmin does not count as the remaining one`, async () => {
      const { s, owner, bCtx } = await setup(status)
      await expect(
        setAdminStatus(bCtx, { adminId: owner.publicId, status: "suspended" }),
      ).rejects.toMatchObject({ code: "LAST_SUPERADMIN" })
      const ref = owner.assignments[0]
      if (!ref) throw new Error("owner assignment missing")
      await expect(unassignRole(bCtx, { adminId: owner.publicId, ...ref })).rejects.toMatchObject({
        code: "LAST_SUPERADMIN",
      })
      expect((await getAdmin(s.p, owner.publicId))?.status).toBe("active")
      expect((await getAdmin(s.p, owner.publicId))?.assignments).toHaveLength(1)
      expect(s.count("audit_log", "action = 'admins:write'")).toBe(0)
    })
  }

  it("removing a SuperAdmin assignment works while another active one remains", async () => {
    const { s, owner, bCtx } = await setup()
    const ref = owner.assignments[0]
    if (!ref) throw new Error("owner assignment missing")
    await unassignRole(bCtx, { adminId: owner.publicId, ...ref })
    expect((await getAdmin(s.p, owner.publicId))?.assignments).toEqual([])
  })
})
