import { handleBlogCommentPost } from "./blogComments"
import { handleCartPost } from "./cartActions"
import { handleProductPost } from "./productPage"

type PagePostContext = Parameters<typeof handleCartPost>[0] &
  Parameters<typeof handleProductPost>[0] &
  Parameters<typeof handleBlogCommentPost>[0]

export async function handlePagePost(context: PagePostContext): Promise<Response | null> {
  const cart = await handleCartPost(context)
  if (cart) return cart
  const product = await handleProductPost(context)
  if (product) return product
  return handleBlogCommentPost(context)
}
