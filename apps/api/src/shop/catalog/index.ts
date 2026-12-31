import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { channelInfoRoute } from "./channelInfo"
import { collectionRoute } from "./collection"
import { facetsRoute } from "./facets"
import { feedRoute } from "./feed"
import { legalPagesRoute } from "./legalPages"
import { listRoute } from "./list"
import { menuRoute } from "./menu"
import { offersRoute } from "./offers"
import { pageRoute } from "./page"
import { placeRoute } from "./place"
import { postRoute } from "./post"
import { postsRoute } from "./posts"
import { postTagRoute } from "./postTag"
import { productRoute } from "./product"
import { redirectRoute } from "./redirect"
import { relatedRoute } from "./related"
import { resolveSlugRoute } from "./resolveSlug"
import { searchRoute } from "./search"
import { sitemapRoute } from "./sitemap"

/**
 * Shop catalog and blog reads (`GET /api/catalog/*`): cacheable, anonymous-segment GETs whose input is
 * the query string. Handlers only read the read model through the read session.
 */
export const catalogRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .route("/", channelInfoRoute)
  .route("/", listRoute)
  .route("/", facetsRoute)
  .route("/", searchRoute)
  .route("/", productRoute)
  .route("/", relatedRoute)
  .route("/", collectionRoute)
  .route("/", pageRoute)
  .route("/", menuRoute)
  .route("/", offersRoute)
  .route("/", legalPagesRoute)
  .route("/", postRoute)
  .route("/", postsRoute)
  .route("/", postTagRoute)
  .route("/", placeRoute)
  .route("/", resolveSlugRoute)
  .route("/", redirectRoute)
  .route("/", feedRoute)
  .route("/", sitemapRoute)
