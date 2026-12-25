const BLOCK = 512

const decoder = new TextDecoder()
const until0 = (bytes: Uint8Array) => {
  const end = bytes.indexOf(0)
  return decoder.decode(end < 0 ? bytes : bytes.subarray(0, end))
}

/** `52 comment=d8eb…\n` lines of an extended header; lengths count bytes, but no value here is cut by it. */
const extended = (text: string) =>
  Object.fromEntries([...text.matchAll(/^\d+ (\w+)=(.*)$/gm)].map(([, key, value]) => [key, value]))

/** Hands out exact pieces of a stream without ever holding more than one of them. */
function pieces(stream: ReadableStream<Uint8Array>, maxBytes: number) {
  const reader = stream.getReader()
  let rest = new Uint8Array()
  let seen = 0
  const more = async () => {
    const { value } = await reader.read()
    if (!value) return false
    seen += value.length
    if (seen > maxBytes) throw new RangeError(`the archive is over ${maxBytes} bytes`)
    rest = new Uint8Array(value)
    return true
  }
  return {
    /** The next `length` bytes, or NULL where the stream ends before them; `keep` false only passes over them. */
    async next(length: number, keep = true): Promise<Uint8Array | null> {
      const out = new Uint8Array(keep ? length : 0)
      let done = 0
      while (done < length) {
        if (rest.length === 0 && !(await more())) return null
        const part = rest.subarray(0, length - done)
        if (keep) out.set(part, done)
        done += part.length
        rest = rest.subarray(part.length)
      }
      return out
    },
    close: () => reader.cancel().catch(() => undefined),
  }
}

/**
 * Reads the plain files of a tar that `wants` picks by path and size, as text. `comment` is what git writes
 * into its archives: the commit they were made of.
 */
export async function readTar(
  stream: ReadableStream<Uint8Array>,
  wants: (path: string, bytes: number) => boolean,
  maxBytes: number,
): Promise<{ comment: string | null; files: Map<string, string> }> {
  const input = pieces(stream, maxBytes)
  const files = new Map<string, string>()
  let comment: string | null = null
  let longPath: string | undefined
  try {
    for (;;) {
      const head = await input.next(BLOCK)
      if (!head || head[0] === 0) return { comment, files }
      const size = Number.parseInt(until0(head.subarray(124, 136)).trim() || "0", 8)
      if (!Number.isSafeInteger(size)) throw new Error("not a tar archive")
      const type = String.fromCharCode(head[156] ?? 0)
      const prefix = until0(head.subarray(345, 500))
      const path = longPath ?? (prefix && `${prefix}/`) + until0(head.subarray(0, 100))
      const isHeader = type === "x" || type === "g"
      const keep = isHeader || ((type === "0" || type === "\0") && wants(path, size))
      const body = await input.next(size, keep)
      if (!body || !(await input.next((BLOCK - (size % BLOCK)) % BLOCK, false))) {
        throw new Error("the archive ends early")
      }
      longPath = undefined
      if (type === "x") longPath = extended(decoder.decode(body)).path
      else if (type === "g") comment = extended(decoder.decode(body)).comment ?? comment
      else if (keep) files.set(path, decoder.decode(body))
    }
  } finally {
    await input.close()
  }
}
