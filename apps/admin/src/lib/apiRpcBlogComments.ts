import { client, procedure } from "./apiRpcShared"

const blogComments = client.admin.blogComments

export const blogCommentsRpc = {
  blogComments: {
    key: () => [["admin", "blogComments"]],
    settings: {
      get: procedure(["admin", "blogComments", "settings", "get"], blogComments.settings.get),
      update: procedure(
        ["admin", "blogComments", "settings", "update"],
        blogComments.settings.update,
      ),
    },
    list: procedure(["admin", "blogComments", "list"], blogComments.list),
    moderate: procedure(["admin", "blogComments", "moderate"], blogComments.moderate),
  },
}
