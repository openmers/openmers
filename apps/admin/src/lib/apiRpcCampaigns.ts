import { client, procedure } from "./apiRpcShared"

const campaigns = client.admin.campaigns

export const campaignsRpc = {
  campaigns: {
    key: () => [["admin", "campaigns"]],
    list: procedure(["admin", "campaigns", "list"], campaigns.list),
    get: procedure(["admin", "campaigns", "get"], campaigns.get),
    create: procedure(["admin", "campaigns", "create"], campaigns.create),
    update: procedure(["admin", "campaigns", "update"], campaigns.update),
    delete: procedure(["admin", "campaigns", "delete"], campaigns.delete),
    duplicate: procedure(["admin", "campaigns", "duplicate"], campaigns.duplicate),
    queue: procedure(["admin", "campaigns", "queue"], campaigns.queue),
    stop: procedure(["admin", "campaigns", "stop"], campaigns.stop),
    testSend: procedure(["admin", "campaigns", "testSend"], campaigns.testSend),
    audience: procedure(["admin", "campaigns", "audience"], campaigns.audience),
    render: procedure(["admin", "campaigns", "render"], campaigns.render),
    preview: procedure(["admin", "campaigns", "preview"], campaigns.preview),
  },
}
