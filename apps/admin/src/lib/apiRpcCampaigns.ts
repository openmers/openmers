import { client, procedure } from "./apiRpcShared"

const { automations, campaigns, launches, marketing, messageTemplates, telegram, whatsapp } =
  client.admin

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
    testSend: procedure(["admin", "automations", "testSend"], automations.testSend),
  },
  telegram: {
    key: () => [["admin", "telegram"]],
    status: procedure(["admin", "telegram", "status"], telegram.status),
    connect: procedure(["admin", "telegram", "connect"], telegram.connect),
    disconnect: procedure(["admin", "telegram", "disconnect"], telegram.disconnect),
  },
  whatsapp: {
    key: () => [["admin", "whatsapp"]],
    status: procedure(["admin", "whatsapp", "status"], whatsapp.status),
    connect: procedure(["admin", "whatsapp", "connect"], whatsapp.connect),
    submit: procedure(["admin", "whatsapp", "submit"], whatsapp.submit),
    disconnect: procedure(["admin", "whatsapp", "disconnect"], whatsapp.disconnect),
  },
  messageTemplates: {
    key: () => [["admin", "messageTemplates"]],
    list: procedure(["admin", "messageTemplates", "list"], messageTemplates.list),
    get: procedure(["admin", "messageTemplates", "get"], messageTemplates.get),
    create: procedure(["admin", "messageTemplates", "create"], messageTemplates.create),
    update: procedure(["admin", "messageTemplates", "update"], messageTemplates.update),
    duplicate: procedure(["admin", "messageTemplates", "duplicate"], messageTemplates.duplicate),
    delete: procedure(["admin", "messageTemplates", "delete"], messageTemplates.delete),
    render: procedure(["admin", "messageTemplates", "render"], messageTemplates.render),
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
    preview: procedure(["admin", "campaigns", "preview"], campaigns.preview),
  },
}
