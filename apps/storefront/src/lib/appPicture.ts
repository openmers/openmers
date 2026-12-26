import { type AppTree, problemTree } from "@openmers/app-view/tree"
import { createShopApi } from "./api"
import { type VisitorContext, visitorFrom } from "./visitor"

/** The page does not wait longer than this for an app; the browser draws it then. */
const WAIT_MS = 400

type View = {
  app: string
  view: string
  /** The view has a function for its first data. */
  loads: boolean
  props: Record<string, unknown> & { lang: string }
}

export type AppPicture = {
  /** What the component is given, with `loaded` when the server had it in time. */
  props: Record<string, unknown>
  /** What the view shows first. */
  first?: AppTree
  /** The first data is there already. */
  ready: boolean
  /** The app cannot be shown: `first` says why. */
  failed?: boolean
}

/** What a view of an app shows first, for the HTML of the page. */
export async function appPicture(
  context: VisitorContext,
  { app, view, loads, props }: View,
): Promise<AppPicture> {
  const without = { props, ready: false }
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), WAIT_MS)
  })
  const asked = createShopApi(props.lang, visitorFrom(context))
    .apps.view({ app, view, props })
    // an app never takes a page of the shop down
    .catch(() => null)
  const answer = await Promise.race([asked, late])
  clearTimeout(timer)
  if (!answer) return without
  const { tree, loaded, problem } = answer
  if (problem !== null) return { ...without, first: problemTree(problem), failed: true }
  return {
    props: loads ? { ...props, loaded } : props,
    first: (tree as AppTree | null) ?? undefined,
    ready: true,
  }
}
