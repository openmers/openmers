import { SeoAdminError } from "./types"

const MAX_PATH_LENGTH = 500
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/
// Browsers treat `\` as `/` and drop tabs/newlines, so `/\evil.com` or `/\t/evil.com` become `//evil.com`.
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this rejects
const UNSAFE_CHAR = /[\\\x00-\x20\x7f]/

/**
 * One canonical redirect path: starts with `/`, has no scheme/host, no query and no fragment, at most
 * 500 characters. The trailing slash is stripped (`/` stays). Percent-encoding is kept as given.
 */
export function normalizePath(input: string): string {
  const raw = input.trim()
  if (raw.length === 0) throw new SeoAdminError("INVALID_INPUT", "path cannot be empty")
  if (!raw.startsWith("/")) throw new SeoAdminError("INVALID_INPUT", "path must start with /")
  if (UNSAFE_CHAR.test(raw)) {
    throw new SeoAdminError(
      "INVALID_INPUT",
      "path cannot include backslashes, spaces or control characters",
    )
  }
  if (raw.startsWith("//")) throw new SeoAdminError("INVALID_INPUT", "path cannot start with //")
  if (SCHEME.test(raw) || raw.includes("://")) {
    throw new SeoAdminError("INVALID_INPUT", "path cannot include a scheme or host")
  }
  if (raw.includes("?") || raw.includes("#")) {
    throw new SeoAdminError("INVALID_INPUT", "path cannot include a query or fragment")
  }
  let path = raw
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1)
  if (path.length > MAX_PATH_LENGTH) {
    throw new SeoAdminError("INVALID_INPUT", `path exceeds ${MAX_PATH_LENGTH} characters`)
  }
  return path
}
