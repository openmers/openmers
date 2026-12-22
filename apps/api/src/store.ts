import { mergeConfig, STORE_DEFAULTS, validateConfig } from "@openmers/core"
import config from "../../../store.config"

/** The store's build-time config; a mistake in it stops the process here, at startup. */
export const store = validateConfig(mergeConfig(STORE_DEFAULTS, config))
