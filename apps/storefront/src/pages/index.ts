/** Astro runs the middleware only for an address it knows; that shows the default language's home here. */
export const ALL = () => new Response(null, { status: 404 })
