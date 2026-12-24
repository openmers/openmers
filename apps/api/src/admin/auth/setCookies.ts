import type { Context } from "hono"
import { forwardSetCookies } from "../../auth/cookies"
import type { RpcEnv } from "../../rpc/context"

/** Better Auth's `Set-Cookie` headers onto the response (`Secure` added on HTTPS, see `forwardSetCookies`). */
export function setCookies(c: Context<RpcEnv>, from: Headers): void {
  const out = new Headers()
  forwardSetCookies(from, out, c.var.rpc.https)
  for (const cookie of out.getSetCookie()) c.header("set-cookie", cookie, { append: true })
}
