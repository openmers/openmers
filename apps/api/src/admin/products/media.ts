import { contract } from "@openmers/contract"
import { getProductMedia, imageView, type ProductMediaItem, setProductMedia } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { assertProductAccess } from "./access"

const procedures = contract.admin.products.media
const get = fromContract(procedures.get)
const set = fromContract(procedures.set)

const view = (rpc: ApiContext, publicId: string, items: ProductMediaItem[]) => ({
  publicId,
  images: items.map(({ id, fileName, mime, ...image }) => ({
    id,
    fileName,
    video: mime?.startsWith("video/") ?? false,
    image: imageView(rpc.platform.storage, image),
  })),
})

/** Product images (`/rpc/admin/products/media/*`), picked from the media library. */
export const productMediaRoutes = new Hono<RpcEnv>()
  .post("/get", get.guard, get.input, async (c) => {
    const { publicId, optionValue } = c.req.valid("json")
    await assertProductAccess(c.var.rpc, procedures.get, "products", publicId)
    const items = await getProductMedia(c.var.rpc.ctx, publicId, optionValue)
    return c.json(view(c.var.rpc, publicId, items), 200)
  })
  .post("/set", set.guard, set.input, async (c) => {
    const input = c.req.valid("json")
    await assertProductAccess(c.var.rpc, procedures.set, "products", input.publicId)
    const items = await setProductMedia(c.var.rpc.ctx, input)
    return c.json(view(c.var.rpc, input.publicId, items), 200)
  })
