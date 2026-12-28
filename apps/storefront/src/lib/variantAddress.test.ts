import { describe, expect, it } from "vitest"
import { variantAddresses } from "./variantAddress"

const variant = (id: string, options: Record<string, string>, inStock = true) => ({
  id,
  inStock,
  options,
})
const asks = (query: string) => new URLSearchParams(query)

describe("variantAddresses", () => {
  const red = variant("v1", { beden: "s", renk: "kırmızı" }, false)
  const blue = variant("v2", { renk: "açık mavi", beden: "s" })
  const large = variant("v3", { renk: "kırmızı", beden: "l" })
  const shop = variantAddresses([red, blue, large], ["renk", "beden"])

  it("writes the options in one order and in plain letters, and finds its way back", () => {
    expect(shop.queryOf(red)).toBe("renk=kirmizi&beden=s")
    expect(shop.queryOf(blue)).toBe("renk=acik-mavi&beden=s")
    for (const each of [red, blue, large]) expect(shop.find(asks(shop.queryOf(each)))).toBe(each)
    expect(shop.find(asks("beden=l&renk=kırmızı"))).toBe(large)
  })

  it("keeps old addresses, leads part of a choice to what is on sale, ignores the rest", () => {
    expect(shop.find(asks("variant=v1"))).toBe(red)
    expect(shop.find(asks("renk=kirmizi&utm_source=mail"))).toBe(large)
    expect(shop.find(asks("renk=mor"))).toBeUndefined()
    expect(shop.find(asks("utm_source=mail"))).toBeUndefined()
  })

  it("names a variant by its id when words cannot tell it apart", () => {
    const twins = [
      variant("a", { size: "+" }),
      variant("b", { size: "S" }),
      variant("c", { size: "s" }),
    ]
    const { queryOf, find } = variantAddresses(twins, ["size"])
    expect(twins.map(queryOf)).toEqual(["variant=a", "variant=b", "variant=c"])
    expect(find(asks("variant=c"))).toBe(twins[2])
    const bare = variantAddresses([variant("a", {}), variant("b", {})], [])
    expect(bare.queryOf(variant("b", {}))).toBe("variant=b")
    // An option may be called "variant" itself
    const named = variantAddresses([variant("x", { variant: "red" })], ["variant"])
    expect(named.find(asks("variant=red"))?.id).toBe("x")
  })
})
