import type { rpc } from "../../lib/api"

export type DraftReview = Awaited<ReturnType<typeof rpc.admin.storeApps.drafts.review>>
