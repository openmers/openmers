import { describe, expect, it } from "vitest"
import { insertCustomer, NOW, seedPair, setup } from "./__testing__/seed"
import { mergeCustomers } from "./mergeCustomers"

describe("mergeCustomers company memberships", () => {
  it("moves memberships to the keeper, which keeps its own where both are members", async () => {
    const s = await setup()
    const { keep, merge } = seedPair(s)
    const other = insertCustomer(s.conn, { channelIds: [s.channelId] })
    const insert = s.conn.prepare(
      `INSERT INTO companies (public_id, name, status, version, created_at, updated_at)
       VALUES (?, 'Merge Co', 'approved', 0, ?, ?)`,
    )
    const companyId = Number(insert.run("com_shared", NOW, NOW).lastInsertRowid)
    const onlySource = Number(insert.run("com_source", NOW, NOW).lastInsertRowid)
    const member = s.conn.prepare(
      `INSERT INTO company_members (public_id, company_id, customer_id, role, created_at, updated_at)
       VALUES (?, ?, ?, 'buyer', ?, ?)`,
    )
    member.run("cmb_merge_keep", companyId, keep.id, NOW, NOW)
    member.run("cmb_merge_source", companyId, merge.id, NOW, NOW)
    member.run("cmb_moved", onlySource, merge.id, NOW, NOW)

    await mergeCustomers(s.platform, {
      keepPublicId: keep.publicId,
      mergePublicId: merge.publicId,
      channelId: s.channelId,
      now: NOW + 1,
    })

    expect(
      s.conn
        .prepare("SELECT public_id, customer_id FROM company_members ORDER BY public_id")
        .raw()
        .all(),
    ).toEqual([
      ["cmb_merge_keep", keep.id],
      ["cmb_moved", keep.id],
    ])
    expect(other.publicId).toMatch(/^cus_/)
  })
})
