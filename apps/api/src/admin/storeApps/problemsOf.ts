import type { DraftReview, Platform } from "@openmers/core"
import { rpcAdminRoutes } from "../../rpc"
import { draftProblems } from "./compile"
import { serviceProblems } from "./services"
import { uiProblems } from "./uiProblems"

/** Everything that keeps a draft from going live. */
export const problemsOf = async (platform: Pick<Platform, "db">, draft: DraftReview) => [
  ...draftProblems(draft, rpcAdminRoutes),
  ...uiProblems(draft.files),
  ...(await serviceProblems(platform, draft.manifest)),
]
