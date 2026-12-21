import { expect, it } from "vitest"
import { NOW, setup } from "../customers/merge/__testing__/seed"
import { createCampaign, deleteCampaign, queueCampaign } from "./index"

it("audits campaign queue and delete", async () => {
  const s = await setup()
  const input = { name: "Sale", subject: "Big sale", body: "Hello there", now: NOW }
  const a = await createCampaign(s.platform, input)
  const b = await createCampaign(s.platform, input)
  await queueCampaign(s.platform, a.publicId, NOW + 1, { requestId: "req_q" })
  await deleteCampaign(s.platform, b.publicId, { requestId: "req_d", now: NOW + 2 })
  const rows = s.conn
    .prepare("SELECT action, entity_public_id AS id, request_id AS req FROM audit_log ORDER BY seq")
    .all()
  expect(rows).toEqual([
    { action: "emailCampaigns:queue", id: a.publicId, req: "req_q" },
    { action: "emailCampaigns:delete", id: b.publicId, req: "req_d" },
  ])
})
