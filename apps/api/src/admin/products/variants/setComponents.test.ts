import { expect, it } from "vitest"
import { harness, setupAndLogin } from "../__testing__/harness"

it("makes a variant a set and shows its contents on the product", async () => {
  const h = await harness()
  h.setup()
  const cookie = await setupAndLogin(h)
  const create = async (name: string, sku: string) => {
    const body = {
      translations: [{ lang: "en", name, slug: sku.toLowerCase() }],
      variants: [{ sku, taxCategoryCode: "standard" }],
    }
    const { publicId } = (await (await h.call("products/create", body, cookie)).json()) as {
      publicId: string
    }
    const get = async () =>
      (await (await h.call("products/get", { publicId }, cookie)).json()) as {
        variants: { publicId: string; components: unknown[] }[]
      }
    return { get, variantId: (await get()).variants[0]?.publicId as string }
  }
  const [set, tea] = [await create("Gift box", "GIFT"), await create("Tea", "TEA")]
  const send = (variantId: string, component: string) =>
    h.call(
      "products/variants/setComponents",
      { variantId, components: [{ variantId: component, quantity: 2 }] },
      cookie,
    )
  expect((await send(set.variantId, tea.variantId)).status).toBe(200)
  expect((await set.get()).variants[0]?.components).toEqual([
    { variantId: tea.variantId, sku: "TEA", name: "Tea", quantity: 2 },
  ])
  const nested = await send(tea.variantId, set.variantId)
  expect(nested.status).toBe(400)
  expect(await nested.text()).toContain("GIFT is a set itself")
  expect((await send(set.variantId, "var_missing")).status).toBe(404)
})
