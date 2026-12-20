import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { collectionHarness, collectionId } from "./__testing__/harness"
import { createCollection } from "./createCollection"
import { moveCollection } from "./moveCollection"

describeOnTargets("moveCollection write-time checks", (getDb) => {
  it("refuses a move that a concurrent move turned into a cycle or an over-deep branch", async () => {
    const s = await collectionHarness(getDb())
    const root = (name: string) =>
      createCollection(s.ctx, { parentId: null, translations: [{ lang: "en", name }] })
    const a = await root("A")
    const b = await root("B")
    const c = await root("C")
    const parentOf = (publicId: string) =>
      s.db
        .prepare("SELECT parent_id FROM collections WHERE id = ?")
        .pluck()
        .get(collectionId(s.db, publicId))
    // Runs another admin's write between this move's reads and its batch.
    const racing = (concurrent: string) => ({
      ...s.ctx,
      platform: {
        ...s.p,
        atomic: (stmts: Parameters<typeof s.p.atomic>[0]) => {
          s.db.exec(concurrent)
          return s.p.atomic(stmts)
        },
      },
    })
    const idOf = (publicId: string) => collectionId(s.db, publicId)

    // B moved under A meanwhile: A under B would close the loop A -> B -> A.
    await expect(
      moveCollection(
        racing(
          `UPDATE collections SET parent_id = ${idOf(a.publicId)} WHERE id = ${idOf(b.publicId)}`,
        ),
        { publicId: a.publicId, parentId: b.publicId, position: 0 },
      ),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    expect(parentOf(a.publicId)).toBeNull()

    // D moved under C meanwhile: C under B (now depth 2) would nest four levels.
    const d = await root("D")
    await expect(
      moveCollection(
        racing(
          `UPDATE collections SET parent_id = ${idOf(c.publicId)} WHERE id = ${idOf(d.publicId)}`,
        ),
        { publicId: c.publicId, parentId: b.publicId, position: 0 },
      ),
    ).rejects.toMatchObject({ code: "CONFLICT" })
    expect(parentOf(c.publicId)).toBeNull()

    // Without a concurrent change the same guard lets a legal move through.
    await moveCollection(s.ctx, { publicId: c.publicId, parentId: a.publicId, position: 0 })
    expect(parentOf(c.publicId)).toBe(idOf(a.publicId))
  })
})
