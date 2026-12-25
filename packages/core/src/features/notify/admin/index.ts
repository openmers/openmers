export { variableNames } from "../../../lib/templateVariables"
export { NotificationAdminError, type NotificationAdminErrorCode } from "./errors"
export {
  getTemplate,
  listNotifications,
  type NotificationAdminCtx,
  type NotificationList,
  type NotificationListRow,
  type TemplateView,
} from "./read"
export {
  type EffectiveTemplate,
  renderPair,
  renderPreview,
  requireType,
  type TemplateTarget,
} from "./template"
export {
  resetTemplate,
  type SaveTemplateInput,
  saveTemplate,
  sendTest,
  setTypeEnabled,
  type TestSendOptions,
  type TestSendResult,
} from "./write"
