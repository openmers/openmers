// The box for news stands beside the e-mail address, but the order is what grants it. Until then this cookie keeps it.
const NAME = "om_news"

export const newsCookie = (wanted: boolean) =>
  `${NAME}=1; Path=/; Max-Age=${wanted ? 86_400 : 0}; HttpOnly; SameSite=Lax`

/** `form`: an address form that is shown again, with what it said. */
export function wantsNews(headers: Headers, form?: FormData): boolean {
  if (form?.get("action") === "address") return form.get("news") === "1"
  return (headers.get("cookie") ?? "").split(/;\s*/).includes(`${NAME}=1`)
}
