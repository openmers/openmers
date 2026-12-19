/** `%` and `_` in user input are literals; pair with `ESCAPE '\'` and always bind as a parameter. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`)
}
