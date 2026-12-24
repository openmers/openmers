import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { accessHarness, NOW } from "./__testing__/harness"
import { getAdmin, listAdmins } from "./adminQueries"
import { resetTwoFactor } from "./resetTwoFactor"

describeOnTargets("resetTwoFactor", (getDb) => {
  it("turns two-step sign-in off for a teammate, never for oneself or a stronger admin", async () => {
    const db = getDb()
    const s = await accessHarness(db)
    const target = await s.seedAdmin("t@example.com", {
      code: "team",
      permissions: ["admins:write"],
      channelId: s.main,
    })
    db.prepare("UPDATE admin_users SET two_factor_enabled = 1").run()
    db.prepare(
      "INSERT INTO admin_two_factors (admin_user_id, secret, backup_codes) VALUES (?, 's', 'c')",
    ).run(target.id)
    db.prepare(
      `INSERT INTO admin_verifications (identifier, value, expires_at, created_at, updated_at)
       VALUES ('trust-device-x', ?, ?, ?, ?)`,
    ).run(String(target.id), NOW * 2, NOW, NOW)
    expect((await getAdmin(s.p, target.publicId))?.twoFactor).toBe(true)
    const [owner] = await listAdmins(s.p)
    await expect(resetTwoFactor(s.owner, { adminId: owner?.publicId ?? "" })).rejects.toMatchObject(
      { code: "FORBIDDEN" },
    )

    await resetTwoFactor(s.owner, { adminId: target.publicId })
    expect((await getAdmin(s.p, target.publicId))?.twoFactor).toBe(false)
    expect(s.count("admin_two_factors", "1")).toBe(0)
    expect(s.count("admin_verifications", "1")).toBe(0)
    expect(s.sessionVersion(target.id)).toBe(1)
  })
})
