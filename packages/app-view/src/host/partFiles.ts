/** Files of `@openmers/shop-ui` whose name a component's name begins with, e.g. `NativeSelectOption` → `native-select`. */
export function fileOf(name: string, files: readonly string[]): string | undefined {
  const plain = name.toLowerCase()
  return files
    .filter((file) => plain.startsWith(file.replaceAll("-", "")))
    .toSorted((a, b) => b.length - a.length)[0]
}
