/** Kept out: what an editor or a package manager adds beside the app's own files. */
const EXTRA =
  /(^|\/)(\.|node_modules\/)|\.d\.ts$|\.test\.[jt]sx?$|(^|\/)(package(-lock)?|tsconfig)\.json$/

export type AppFolder = { key: string; files: { name: string; text: string }[] }

/** The app in a chosen folder: its name is the app's key, its scripts and `app.json` are the files. */
export async function readAppFolder(chosen: readonly File[]): Promise<AppFolder> {
  const files = chosen
    .map((file) => ({ file, path: file.webkitRelativePath }))
    .map(({ file, path }) => ({ file, name: path.slice(path.indexOf("/") + 1) }))
    .filter(({ name }) => /\.(json|[jt]sx?)$/.test(name) && !EXTRA.test(name))
  return {
    key: (chosen[0]?.webkitRelativePath.split("/")[0] ?? "").toLowerCase().replace(/[ _]+/g, "-"),
    files: await Promise.all(
      files.map(async ({ file, name }) => ({ name, text: await file.text() })),
    ),
  }
}
