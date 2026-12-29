export { DEFAULT_DAYS as AUTOMATION_DAYS, getAutomation, listAutomations } from "./read"
export { recordProductView } from "./recordView"
export { AUTOMATION_SEND_EVENT, runAutomations } from "./run"
export { createAutomationHandlers, renderMessage, sendAutomationTest } from "./send"
export { type AutomationTemplate, automationTemplates } from "./templates"
export {
  type Automation,
  type AutomationCtx,
  AutomationError,
  type AutomationTrigger,
  type MessageInput,
} from "./types"
export {
  type AutomationPatch,
  createAutomation,
  deleteAutomation,
  duplicateAutomation,
  type NewAutomation,
  updateAutomation,
} from "./write"
