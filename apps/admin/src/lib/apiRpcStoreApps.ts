import { client, procedure } from "./apiRpcShared"

const { serviceKeys } = client.admin

const storeApps = client.admin.storeApps
const { drafts } = storeApps

export const storeAppsRpc = {
  serviceKeys: {
    list: procedure(["admin", "serviceKeys", "list"], serviceKeys.list),
    save: procedure(["admin", "serviceKeys", "save"], serviceKeys.save),
    remove: procedure(["admin", "serviceKeys", "remove"], serviceKeys.remove),
  },
  storeApps: {
    key: () => [["admin", "storeApps"]],
    list: procedure(["admin", "storeApps", "list"], storeApps.list),
    catalog: procedure(["admin", "storeApps", "catalog"], storeApps.catalog),
    menu: procedure(["admin", "storeApps", "menu"], storeApps.menu),
    versions: procedure(["admin", "storeApps", "versions"], storeApps.versions),
    check: procedure(["admin", "storeApps", "check"], storeApps.check),
    setEnabled: procedure(["admin", "storeApps", "setEnabled"], storeApps.setEnabled),
    page: procedure(["admin", "storeApps", "page"], storeApps.page),
    run: procedure(["admin", "storeApps", "run"], storeApps.run),
    drafts: {
      create: procedure(["admin", "storeApps", "drafts", "create"], drafts.create),
      fromStore: procedure(["admin", "storeApps", "drafts", "fromStore"], drafts.fromStore),
      update: procedure(["admin", "storeApps", "drafts", "update"], drafts.update),
      review: procedure(["admin", "storeApps", "drafts", "review"], drafts.review),
      files: {
        write: procedure(["admin", "storeApps", "drafts", "files", "write"], drafts.files.write),
      },
      try: procedure(["admin", "storeApps", "drafts", "try"], drafts.try),
      rehearse: procedure(["admin", "storeApps", "drafts", "rehearse"], drafts.rehearse),
      seen: procedure(["admin", "storeApps", "drafts", "seen"], drafts.seen),
      rebase: procedure(["admin", "storeApps", "drafts", "rebase"], drafts.rebase),
      apply: procedure(["admin", "storeApps", "drafts", "apply"], drafts.apply),
      discard: procedure(["admin", "storeApps", "drafts", "discard"], drafts.discard),
    },
  },
}
