/** Bindings of the storefront Worker (`wrangler.jsonc`); only what the code reads. */
declare module "cloudflare:workers" {
  export function waitUntil(promise: Promise<unknown>): void
  export const env: { API: { fetch(request: Request): Promise<Response> } }
}
