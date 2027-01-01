import { expect, it } from "vitest"
import { prepare } from "./__testing__/facetValuesHarness"
import { createProduct } from "./createProduct"
import { deleteProduct } from "./deleteProduct"
import { usedOptions } from "./queries/usedOptions"

it("offers the options of the shop's products, the most used first", async () => {
  const h = await prepare()
  const lang = h.ctx.channel.defaultLang
  const make = (name: string, option: string, values: string[]) =>
    createProduct(h.ctx, {
      translations: [{ lang, name, slug: name.toLowerCase() }],
      options: [
        {
          code: option.toLowerCase(),
          name: option,
          values: values.map((value) => ({ code: value.toLowerCase(), name: value })),
        },
      ],
      variants: values.map((value) => ({
        taxCategoryCode: "standard",
        optionValues: [{ option: option.toLowerCase(), value: value.toLowerCase() }],
      })),
    })
  await make("One", "Color", ["Black", "Blue"])
  await make("Two", "Color", ["Blue"])
  await make("Three", "Size", ["S"])
  const gone = await make("Four", "Scent", ["Rose"])
  await deleteProduct(h.ctx, { publicId: gone.publicId, version: 0 })
  expect(await usedOptions(h.ctx)).toEqual([
    { name: "Color", values: ["Blue", "Black"] },
    { name: "Size", values: ["S"] },
  ])
})
