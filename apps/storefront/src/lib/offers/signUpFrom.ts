/** What a pop-up's form sent, checked as far as the shop's own API needs it. */
export function signUpFrom(
  body: unknown,
): { id: string; email: string; name?: string; lang: string } | null {
  const { id, email, name, lang } = (body ?? {}) as Record<string, unknown>
  if (typeof id !== "string" || !/^off_\w{1,60}$/.test(id)) return null
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+$/.test(email.trim())) return null
  if (typeof lang !== "string" || !/^[A-Za-z-]{2,16}$/.test(lang)) return null
  return {
    id,
    email: email.trim(),
    lang,
    ...(typeof name === "string" && name.trim() ? { name: name.trim().slice(0, 100) } : {}),
  }
}
