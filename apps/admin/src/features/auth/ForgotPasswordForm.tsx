import { Alert } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { AuthCard } from "./AuthCard"

const fields = [{ name: "email", label: m.email(), type: "email", autoComplete: "username" }]

/**
 * Public page that asks for a reset link. The API answers the same for every address, so the
 * confirmation never tells whether an admin account exists.
 */
export function ForgotPasswordForm() {
  const request = useMutation({
    mutationFn: (email: string) => rpc.admin.auth.requestPasswordReset({ email }),
  })

  return (
    <AuthCard
      title={m.reset_your_password()}
      fields={fields}
      submitLabel={m.send_reset_link()}
      pending={request.isPending}
      error={request.error ? toApiError(request.error).message : undefined}
      onSubmit={(values) => request.mutate(values.email ?? "")}
      footer={
        <>
          {request.isSuccess ? (
            <Alert variant="success">{m.if_an_active_admin_account_uses_this_address()}</Alert>
          ) : null}
          <Link to="/login" className="text-sm self-center hover:underline">
            {m.back_to_sign_in()}
          </Link>
        </>
      }
    />
  )
}
