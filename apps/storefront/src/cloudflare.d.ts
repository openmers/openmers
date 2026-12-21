/** Bindings of the storefront Worker (`wrangler.jsonc`); only what the code reads. */
declare module "cloudflare:workers" {
  export const env: { API: { fetch(request: Request): Promise<Response> } }
}
