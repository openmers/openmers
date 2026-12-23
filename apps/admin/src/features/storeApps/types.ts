import type { rpc } from "../../lib/api"

export type DraftReview = Awaited<ReturnType<typeof rpc.admin.storeApps.drafts.review>>
export type Trial = Awaited<ReturnType<typeof rpc.admin.storeApps.drafts.rehearse>>
