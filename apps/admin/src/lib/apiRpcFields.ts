import { client, procedure } from "./apiRpcShared"

const fields = client.admin.fieldDefinitions
const values = client.admin.recordFields
const types = client.admin.contentTypes
const entries = client.admin.contentEntries

export const fieldDefinitionsRpc = {
  fieldDefinitions: {
    key: () => [["admin", "fieldDefinitions"]],
    list: procedure(["admin", "fieldDefinitions", "list"], fields.list),
    create: procedure(["admin", "fieldDefinitions", "create"], fields.create),
    update: procedure(["admin", "fieldDefinitions", "update"], fields.update),
    delete: procedure(["admin", "fieldDefinitions", "delete"], fields.delete),
    order: procedure(["admin", "fieldDefinitions", "order"], fields.order),
  },
  contentTypes: {
    key: () => [["admin", "contentTypes"]],
    list: procedure(["admin", "contentTypes", "list"], types.list),
    create: procedure(["admin", "contentTypes", "create"], types.create),
    update: procedure(["admin", "contentTypes", "update"], types.update),
    delete: procedure(["admin", "contentTypes", "delete"], types.delete),
  },
  contentEntries: {
    key: () => [["admin", "contentEntries"]],
    list: procedure(["admin", "contentEntries", "list"], entries.list),
    get: procedure(["admin", "contentEntries", "get"], entries.get),
    create: procedure(["admin", "contentEntries", "create"], entries.create),
    update: procedure(["admin", "contentEntries", "update"], entries.update),
    delete: procedure(["admin", "contentEntries", "delete"], entries.delete),
  },
  recordFields: {
    get: procedure(["admin", "recordFields", "get"], values.get),
    set: procedure(["admin", "recordFields", "set"], values.set),
  },
}
