import type { StoreConfig, StoreConfigInput } from "./types"

/**
 * Pure merge of a store's build-time config over the defaults. Only keys the store gives override the
 * defaults; nested objects are merged one level deep and arrays are replaced (never concatenated).
 */
export function mergeConfig(defaults: StoreConfig, config: StoreConfigInput = {}): StoreConfig {
  return {
    // unknown keys stay, so `validateConfig` can refuse a typo instead of it being dropped here
    ...config,
    payments: config.payments ?? defaults.payments,
    email: config.email ?? defaults.email,
    sms: config.sms ?? defaults.sms,
    customFields: { ...defaults.customFields, ...config.customFields },
    images: { ...defaults.images, ...config.images },
  }
}
