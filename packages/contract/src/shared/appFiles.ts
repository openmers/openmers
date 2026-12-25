/** Kept out: what an editor, a repository or a package manager adds beside the app's own files. */
const EXTRA =
  /(^|\/)(\.|node_modules\/)|\.d\.ts$|\.test\.[jt]sx?$|(^|\/)(package(-lock)?|tsconfig)\.json$/

/** Whether a file of a folder belongs to the small app in it: its scripts and `app.json`. */
export const isAppFile = (name: string) => /\.(json|[jt]sx?)$/.test(name) && !EXTRA.test(name)
