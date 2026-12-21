import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { count, facetHarness, facetValueId } from "./__testing__/harness"
import { createFacet } from "./createFacet"
import { createFacetValue } from "./createFacetValue"
import { deleteFacet } from "./deleteFacet"
import { deleteFacetValue } from "./deleteFacetValue"

const EN = [{ lang: "en", name: "Color" }]

describeOnTargets("facet delete vs collection rules", (getDb) => {
  it("refuses deleting a value or facet referenced by a collection rule until the rule drops it", async () => {
    const s = await facetHarness(getDb())
    await createFacet(s.ctx, { code: "color", translations: EN })
    await createFacetValue(s.ctx, {
      facetCode: "color",
      code: "red",
      translations: [{ lang: "en", name: "Red" }],
    })
    const id = facetValueId(s.db, "color", "red")
    s.db
      .prepare(
        `INSERT INTO collections (public_id, position, filters, created_at, updated_at)
         VALUES ('col_rule', 0, ?, 1, 1)`,
      )
      .run(JSON.stringify([{ code: "facetValues", args: { match: "all", facetValueIds: [id] } }]))

    await expect(
      deleteFacetValue(s.ctx, { facetCode: "color", code: "red" }),
    ).rejects.toMatchObject({ code: "CONFLICT", message: expect.stringContaining("1 rule") })
    await expect(deleteFacet(s.ctx, { code: "color" })).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("1 rule"),
    })
    expect(count(s.db, "facet_values")).toBe(1)

    s.db
      .prepare("UPDATE collections SET filters = ? WHERE public_id = 'col_rule'")
      .run(JSON.stringify([{ code: "facetValues", args: { match: "all", facetValueIds: [] } }]))
    await deleteFacetValue(s.ctx, { facetCode: "color", code: "red" })
    expect(count(s.db, "facet_values")).toBe(0)
  })
})
