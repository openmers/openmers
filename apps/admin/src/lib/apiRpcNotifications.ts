import { client, procedure } from "./apiRpcShared"

const { notifications } = client.admin

export const notificationsRpc = {
  notifications: {
    key: () => [["admin", "notifications"]],
    list: procedure(["admin", "notifications", "list"], notifications.list),
    templates: {
      get: procedure(["admin", "notifications", "templates", "get"], notifications.templates.get),
      save: procedure(
        ["admin", "notifications", "templates", "save"],
        notifications.templates.save,
      ),
      reset: procedure(
        ["admin", "notifications", "templates", "reset"],
        notifications.templates.reset,
      ),
    },
    preview: procedure(["admin", "notifications", "preview"], notifications.preview),
    testSend: procedure(["admin", "notifications", "testSend"], notifications.testSend),
    service: {
      events: procedure(
        ["admin", "notifications", "service", "events"],
        notifications.service.events,
      ),
      use: procedure(["admin", "notifications", "service", "use"], notifications.service.use),
      stop: procedure(["admin", "notifications", "service", "stop"], notifications.service.stop),
    },
    settings: {
      update: procedure(
        ["admin", "notifications", "settings", "update"],
        notifications.settings.update,
      ),
      staff: procedure(
        ["admin", "notifications", "settings", "staff"],
        notifications.settings.staff,
      ),
    },
  },
}
