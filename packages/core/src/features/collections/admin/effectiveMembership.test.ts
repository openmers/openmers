import { describe, expect, it } from "vitest"
import { effectiveVariantIds, filterInheritedMemberships } from "./effectiveMembership"
import type { FilterNode } from "./resolveFilters"

const node = (id: number, parentId: number | null, inheritFilters = true): FilterNode => ({
  id,
  parentId,
  inheritFilters,
  filters: null,
})

// Root 1 → child 2 → grandchild 3, both descendants inheriting; 4 is a root with no parent.
const byId = new Map([node(1, null), node(2, 1), node(3, 2), node(4, null)].map((n) => [n.id, n]))

const members = new Map<number, Set<number>>([
  [1, new Set([10, 11, 12])],
  [2, new Set([10, 11])],
  [3, new Set([10, 11, 12])],
  [4, new Set([20, 21])],
])

describe("effectiveVariantIds", () => {
  it("intersects own membership with every ancestor in a three-level chain", () => {
    expect(effectiveVariantIds(byId.get(3) as FilterNode, members, byId)).toEqual(new Set([10, 11]))
  })

  it("drops a variant missing from one ancestor", () => {
    const withoutRoot11 = new Map(members).set(1, new Set([10, 12]))
    expect(effectiveVariantIds(byId.get(3) as FilterNode, withoutRoot11, byId)).toEqual(
      new Set([10]),
    )
  })

  it("returns a copy of own membership when there are no ancestors", () => {
    const own = members.get(4)
    const effective = effectiveVariantIds(byId.get(4) as FilterNode, members, byId)
    expect(effective).toEqual(new Set([20, 21]))
    expect(effective).not.toBe(own)
  })

  it("ignores ancestors when the collection does not inherit", () => {
    const loose = node(3, 2, false)
    expect(effectiveVariantIds(loose, members, byId)).toEqual(new Set([10, 11, 12]))
  })

  it("is empty for a collection with no membership", () => {
    expect(effectiveVariantIds(node(9, null), members, byId)).toEqual(new Set())
  })
})

describe("filterInheritedMemberships", () => {
  it("keeps pairs whose whole chain holds the variant and drops the rest", () => {
    const rows = [
      { variantId: 10, collectionId: 1 },
      { variantId: 10, collectionId: 2 },
      { variantId: 10, collectionId: 3 },
      // 12 is not in the middle ancestor 2, so its grandchild pair goes.
      { variantId: 12, collectionId: 1 },
      { variantId: 12, collectionId: 3 },
      { variantId: 20, collectionId: 4 },
    ]
    expect(filterInheritedMemberships(rows, byId)).toEqual([
      { variantId: 10, collectionId: 1 },
      { variantId: 10, collectionId: 2 },
      { variantId: 10, collectionId: 3 },
      { variantId: 12, collectionId: 1 },
      { variantId: 20, collectionId: 4 },
    ])
  })

  it("drops pairs for an unknown collection", () => {
    expect(filterInheritedMemberships([{ variantId: 10, collectionId: 99 }], byId)).toEqual([])
  })
})
