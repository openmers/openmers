import { TELEGRAM_HOOK_PATH, WHATSAPP_HOOK_PATH } from "@openmers/core"
import type { Hono } from "hono"
import type { AppEnv } from "../http/env"
import { telegramHook } from "./telegram"
import { whatsappHook, whatsappHookCheck } from "./whatsapp"

/** Where the services marketing messages go through report answers. */
export function mountMessageHooks(app: Hono<AppEnv>) {
  app.post(`${TELEGRAM_HOOK_PATH}:channel`, telegramHook)
  app.get(`${WHATSAPP_HOOK_PATH}:channel`, whatsappHookCheck)
  app.post(`${WHATSAPP_HOOK_PATH}:channel`, whatsappHook)
}
