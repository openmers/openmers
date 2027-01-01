import { client, procedure } from "./apiRpcShared"

const products = client.admin.products
const themes = client.admin.themes
const apps = client.admin.apps
const onboarding = client.admin.onboarding

export const productsRpc = {
  me: procedure(["admin", "me"], client.admin.me),
  products: {
    key: () => [["admin", "products"]],
    list: procedure(["admin", "products", "list"], products.list),
    labels: procedure(["admin", "products", "labels"], products.labels),
    usedOptions: procedure(["admin", "products", "usedOptions"], products.usedOptions),
    get: procedure(["admin", "products", "get"], products.get),
    create: procedure(["admin", "products", "create"], products.create),
    createMany: procedure(["admin", "products", "createMany"], products.createMany),
    upsertMany: procedure(["admin", "products", "upsertMany"], products.upsertMany),
    importCsv: procedure(["admin", "products", "importCsv"], products.importCsv),
    update: procedure(["admin", "products", "update"], products.update),
    setOptions: procedure(["admin", "products", "setOptions"], products.setOptions),
    duplicate: procedure(["admin", "products", "duplicate"], products.duplicate),
    delete: procedure(["admin", "products", "delete"], products.delete),
    deleteMany: procedure(["admin", "products", "deleteMany"], products.deleteMany),
    updateMany: procedure(["admin", "products", "updateMany"], products.updateMany),
    variants: {
      create: procedure(["admin", "products", "variants", "create"], products.variants.create),
      update: procedure(["admin", "products", "variants", "update"], products.variants.update),
      updateMany: procedure(
        ["admin", "products", "variants", "updateMany"],
        products.variants.updateMany,
      ),
      remove: procedure(["admin", "products", "variants", "remove"], products.variants.remove),
      setComponents: procedure(
        ["admin", "products", "variants", "setComponents"],
        products.variants.setComponents,
      ),
      changeUnitFactor: procedure(
        ["admin", "products", "variants", "changeUnitFactor"],
        products.variants.changeUnitFactor,
      ),
    },
    media: {
      get: procedure(["admin", "products", "media", "get"], products.media.get),
      set: procedure(["admin", "products", "media", "set"], products.media.set),
    },
    related: {
      get: procedure(["admin", "products", "related", "get"], products.related.get),
      set: procedure(["admin", "products", "related", "set"], products.related.set),
    },
    digital: {
      list: procedure(["admin", "products", "digital", "list"], products.digital.list),
      attach: procedure(["admin", "products", "digital", "attach"], products.digital.attach),
      remove: procedure(["admin", "products", "digital", "remove"], products.digital.remove),
    },
  },
  themes: {
    key: () => [["admin", "themes"]],
    state: procedure(["admin", "themes", "state"], themes.state),
    changeSettings: procedure(["admin", "themes", "changeSettings"], themes.changeSettings),
    saveDraftSettings: procedure(
      ["admin", "themes", "saveDraftSettings"],
      themes.saveDraftSettings,
    ),
    publishSettings: procedure(["admin", "themes", "publishSettings"], themes.publishSettings),
    publishBuild: procedure(["admin", "themes", "publishBuild"], themes.publishBuild),
    rollback: procedure(["admin", "themes", "rollback"], themes.rollback),
  },
  apps: {
    key: () => [["admin", "apps"]],
    list: procedure(["admin", "apps", "list"], apps.list),
    installPrivate: procedure(["admin", "apps", "installPrivate"], apps.installPrivate),
    uninstall: procedure(["admin", "apps", "uninstall"], apps.uninstall),
    sessionToken: procedure(["admin", "apps", "sessionToken"], apps.sessionToken),
    resumeWebhooks: procedure(["admin", "apps", "resumeWebhooks"], apps.resumeWebhooks),
    rotateWebhookSecret: procedure(
      ["admin", "apps", "rotateWebhookSecret"],
      apps.rotateWebhookSecret,
    ),
  },
  onboarding: {
    key: () => [["admin", "onboarding"]],
    checklist: procedure(["admin", "onboarding", "checklist"], onboarding.checklist),
    goals: procedure(["admin", "onboarding", "goals"], onboarding.goals),
  },
}
