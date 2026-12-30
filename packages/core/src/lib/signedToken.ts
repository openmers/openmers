// A text signed for a link in a mail: base64url(text) and an HMAC-SHA-256 under a key derived from the
// auth secret and the purpose, so a token of one purpose never works for another. Web Crypto only.

const encoder = new TextEncoder()
const decoder = new TextDecoder()

export type TokenSigner = {
  sign(text: string): Promise<string>
  /** The signed text when the signature holds, else `null`. */
  verify(token: string): Promise<string | null>
  /** For a link in a text message, where each letter costs: the readable text itself with 60 bits of its signature. */
  signShort(text: string): Promise<string>
  verifyShort(token: string): Promise<string | null>
}

function b64url(bytes: Uint8Array): string {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
}

function fromB64url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null
  try {
    return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
      c.charCodeAt(0),
    )
  } catch {
    return null
  }
}

export function createTokenSigner(purpose: string, secret: string): TokenSigner {
  if (secret.length === 0) throw new RangeError("secret cannot be empty")
  const key = crypto.subtle.importKey(
    "raw",
    encoder.encode(`${purpose}:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  )
  const short = async (text: string) => {
    // the mark keeps it apart from the payload of a long token
    const sig = await crypto.subtle.sign("HMAC", await key, encoder.encode(`short:${text}`))
    return `${text}.${b64url(new Uint8Array(sig)).slice(0, 10)}`
  }
  return {
    signShort: short,
    async verifyShort(token) {
      const text = token.slice(0, token.lastIndexOf("."))
      const right = await short(text)
      if (right.length !== token.length) return null
      let differs = 0
      for (let i = 0; i < right.length; i += 1) differs |= right.charCodeAt(i) ^ token.charCodeAt(i)
      return differs === 0 ? text : null
    },
    async sign(text) {
      const payload = b64url(encoder.encode(text))
      const sig = await crypto.subtle.sign("HMAC", await key, encoder.encode(payload))
      return `${payload}.${b64url(new Uint8Array(sig))}`
    },
    async verify(token) {
      const [payload, sigPart, extra] = token.split(".")
      if (!payload || !sigPart || extra !== undefined) return null
      const sig = fromB64url(sigPart)
      const body = fromB64url(payload)
      if (!sig || !body) return null
      // constant-time comparison inside Web Crypto `verify`
      const valid = await crypto.subtle.verify("HMAC", await key, sig, encoder.encode(payload))
      return valid ? decoder.decode(body) : null
    },
  }
}
