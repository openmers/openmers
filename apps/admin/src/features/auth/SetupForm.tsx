import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { meQuery } from "../../lib/session"
import { AuthCard } from "./AuthCard"
import { StoreFields } from "./StoreFields"

const fields = [
  { name: "name", label: "Your name", type: "text", autoComplete: "name" },
  { name: "email", label: "Email", type: "email", autoComplete: "username" },
  { name: "password", label: "Password", type: "password", autoComplete: "new-password" },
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
      await rpc.admin.auth.login(owner).catch(() => undefined)
      queryClient.removeQueries({ queryKey: meQuery().queryKey })
    },
    onSuccess: () => navigate({ to: "/" }),
  })
  const error = setup.error ? toApiError(setup.error) : undefined

  return (
    <AuthCard
      title="Set up your store"
      fields={fields}
      submitLabel="Create store"
      pending={setup.isPending}
      error={error?.code === "SETUP_DONE" ? `${error.message} Sign in instead.` : error?.message}
      onSubmit={(values) => setup.mutate(values)}
    >
      <StoreFields />
    </AuthCard>
  )
}
