import { SeoAdminError } from "./types"

const MAX_PATH_LENGTH = 500
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/
// Browsers treat `\` as `/` and drop tabs/newlines, so `/\evil.com` or `/\t/evil.com` become `//evil.com`.
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this rejects
const UNSAFE_CHAR = /[\\\x00-\x20\x7f]/

/**
 * One canonical redirect path: starts with `/`, has no scheme/host, no query and no fragment, at most
 * 500 characters. The trailing slash is stripped (`/` stays). The result is percent-encoded the way
 * a browser sends it (`/ürün` and `/%c3%bcr%C3%BCn` both become `/%C3%BCr%C3%BCn`), never twice.
 */
export function normalizePath(input: string): string {
  const path = encodePath(trimPath(input))
  // The stored, encoded form is what the admin API sends back, so it must fit the same limit.
  if (path.length > MAX_PATH_LENGTH) {
    throw new SeoAdminError("INVALID_INPUT", `path exceeds ${MAX_PATH_LENGTH} characters encoded`)
  }
  return path
}

/**
 * Every form a stored row may hold for this path: the encoded one, plus the as-given and decoded forms
 * written before paths were encoded. Throws like `normalizePath`, except on the encoded length.
 */
export function pathForms(input: string): string[] {
  const given = trimPath(input)
  const encoded = encodePath(given)
  let decoded = encoded
  try {
    decoded = decodeURI(encoded)
  } catch {}
  return [...new Set([encoded, given, decoded])]
}

// Valid escapes keep their byte with upper-case hex; everything else (a lone `%` too) is encoded.
function encodePath(path: string): string {
  try {
    return path
      .split(/(%[0-9A-Fa-f]{2})/)
      .map((part, i) => (i % 2 === 1 ? part.toUpperCase() : encodeURI(part)))
      .join("")
  } catch {
    throw new SeoAdminError("INVALID_INPUT", "path is not valid text")
  }
}

function trimPath(input: string): string {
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
