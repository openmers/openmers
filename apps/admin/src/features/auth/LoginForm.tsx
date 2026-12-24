import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { meQuery, safeRedirect } from "../../lib/session"
import { m } from "../../paraglide/messages.js"
import { AuthCard } from "./AuthCard"
import { TwoStepForm } from "./TwoStepForm"

const fields = [
  { name: "email", label: m.email(), type: "email", autoComplete: "username" },
  { name: "password", label: m.password(), type: "password", autoComplete: "current-password" },
]

export function LoginForm({ redirect }: { redirect?: string }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [secondStep, setSecondStep] = useState(false)
  async function enter() {
    // A fresh session may carry different permissions; reload `me` before entering the app.
    queryClient.removeQueries({ queryKey: meQuery().queryKey })
    await queryClient.fetchQuery(meQuery())
    await navigate({ href: safeRedirect(redirect) })
  }
  const login = useMutation({
    mutationFn: async (values: Record<string, string>) => {
      const { twoFactor } = await rpc.admin.auth.login({
        email: values.email ?? "",
        password: values.password ?? "",
      })
      if (twoFactor) setSecondStep(true)
      else await enter()
    },
  })
  if (secondStep) return <TwoStepForm onDone={enter} onRestart={() => setSecondStep(false)} />

  return (
    <AuthCard
      title={m.sign_in()}
      fields={fields}
      submitLabel={m.sign_in()}
      pending={login.isPending}
      error={login.error ? toApiError(login.error).message : undefined}
      onSubmit={(values) => login.mutate(values)}
      footer={
        <Link to="/forgot-password" className="text-sm self-center hover:underline">
          {m.forgot_password()}
        </Link>
      }
    />
  )
}
