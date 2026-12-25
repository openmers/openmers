/** Cookies only this Worker can read or write: AES-GCM with a key of its own. */
export type Sealer = {
  seal(name: string, value: unknown, until: number): Promise<string>
  open(name: string, request: Request, now: number): Promise<unknown>
}

const COOKIE = "Path=/; HttpOnly; Secure; SameSite=Lax"
export const forget = (name: string) => `__Host-${name}=; ${COOKIE}; Max-Age=0`

const toText = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
const toBytes = (text: string) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0))

export function createSealer(secret: string): Sealer {
  const key = crypto.subtle
    .digest("SHA-256", new TextEncoder().encode(secret))
    .then((raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]))
  // the name is sealed in, so one cookie never passes for another
  const algorithm = (name: string, iv: Uint8Array<ArrayBuffer>) => ({
    name: "AES-GCM",
    iv,
    additionalData: new TextEncoder().encode(name),
  })
  return {
    async seal(name, value, until) {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const text = new TextEncoder().encode(JSON.stringify({ value, until }))
      const sealed = await crypto.subtle.encrypt(algorithm(name, iv), await key, text)
      return `__Host-${name}=${toText(iv)}.${toText(new Uint8Array(sealed))}; ${COOKIE}`
    },
    async open(name, request, now) {
      const cookies = (request.headers.get("cookie") ?? "").split("; ")
      const found = cookies.find((cookie) => cookie.startsWith(`__Host-${name}=`))
      const [iv, sealed] = found?.slice(name.length + 8).split(".") ?? []
      if (!iv || !sealed) return null
      try {
        const text = await crypto.subtle.decrypt(
          algorithm(name, toBytes(iv)),
          await key,
          toBytes(sealed),
        )
        const { value, until } = JSON.parse(new TextDecoder().decode(text))
        return until > now ? value : null
      } catch {
        return null
      }
    },
  }
}
