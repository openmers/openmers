/** Apps for all shops, each version read and approved. */
export const APP_STORE_URL = "https://apps.openmers.com"

/** Kept out: what an editor, a repository or a package manager adds, and tests, beside the app's own files. */
const EXTRA =
  /(^|\/)(\.|node_modules\/)|\.d\.ts$|\.test\.[jt]sx?$|(^|\/)tests?\/|\.config\.[jt]s$|(^|\/)(package(-lock)?|tsconfig)\.json$/

/** Whether a file of a folder belongs to the small app in it: its scripts and `app.json`. */
export const isAppFile = (name: string) => /\.(json|[jt]sx?)$/.test(name) && !EXTRA.test(name)
