import { client, procedure } from "./apiRpcShared"

const { automations, campaigns, launches, marketing } = client.admin

export const campaignsRpc = {
  automations: {
    key: () => [["admin", "automations"]],
    list: procedure(["admin", "automations", "list"], automations.list),
    get: procedure(["admin", "automations", "get"], automations.get),
    templates: procedure(["admin", "automations", "templates"], automations.templates),
    create: procedure(["admin", "automations", "create"], automations.create),
    update: procedure(["admin", "automations", "update"], automations.update),
    duplicate: procedure(["admin", "automations", "duplicate"], automations.duplicate),
    delete: procedure(["admin", "automations", "delete"], automations.delete),
    render: procedure(["admin", "automations", "render"], automations.render),
    testSend: procedure(["admin", "automations", "testSend"], automations.testSend),
  },
  launches: {
    key: () => [["admin", "launches"]],
    list: procedure(["admin", "launches", "list"], launches.list),
    get: procedure(["admin", "launches", "get"], launches.get),
    create: procedure(["admin", "launches", "create"], launches.create),
    update: procedure(["admin", "launches", "update"], launches.update),
    schedule: procedure(["admin", "launches", "schedule"], launches.schedule),
    unschedule: procedure(["admin", "launches", "unschedule"], launches.unschedule),
    end: procedure(["admin", "launches", "end"], launches.end),
    delete: procedure(["admin", "launches", "delete"], launches.delete),
  },
  marketing: {
    key: () => [["admin", "marketing"]],
    report: procedure(["admin", "marketing", "report"], marketing.report),
    get: procedure(["admin", "marketing", "get"], marketing.get),
    create: procedure(["admin", "marketing", "create"], marketing.create),
    update: procedure(["admin", "marketing", "update"], marketing.update),
    delete: procedure(["admin", "marketing", "delete"], marketing.delete),
  },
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
