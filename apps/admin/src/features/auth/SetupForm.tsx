import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { meQuery } from "../../lib/session"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"
import { AuthCard } from "./AuthCard"
import { StoreFields } from "./StoreFields"

const fields = [
  { name: "name", label: m.your_name(), type: "text", autoComplete: "name" },
  { name: "email", label: m.email(), type: "email", autoComplete: "username" },
  { name: "password", label: m.password(), type: "password", autoComplete: "new-password" },
]

/** First run: creates the first admin and sets the store basics; the API closes this endpoint once setup is done. */
export function SetupForm() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const setup = useMutation({
    mutationFn: async (values: Record<string, string>) => {
      const owner = { email: values.email ?? "", password: values.password ?? "" }
      await rpc.admin.setup.create({
        ...owner,
        name: values.name ?? "",
        store: {
          name: values.storeName ?? "",
          currency: values.currency ?? "USD",
          lang: values.lang ?? "en",
          timezone: values.timezone ?? "UTC",
          country: values.country,
          pricesIncludeTax: values.pricesIncludeTax === "true",
        },
      })
      // The store exists now; if signing in fails, the login page takes over.
      await rpc.admin.auth
        .login(owner)
        .then(() => rpc.admin.auth.changeLanguage({ lang: getLocale() }))
        .catch(() => undefined)
      queryClient.removeQueries({ queryKey: meQuery().queryKey })
    },
    onSuccess: () => navigate({ to: "/" }),
  })
  const error = setup.error ? toApiError(setup.error) : undefined

  return (
    <AuthCard
      title={m.set_up_your_store()}
      fields={fields}
      submitLabel={m.create_store()}
      pending={setup.isPending}
      error={
        error?.code === "SETUP_DONE"
          ? m.sign_in_instead({ message: error.message })
          : error?.message
      }
      onSubmit={(values) => setup.mutate(values)}
    >
      <StoreFields />
    </AuthCard>
  )
}
