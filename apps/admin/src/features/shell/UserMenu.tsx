import {
  Avatar,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  toast,
} from "@openmers/ui"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { meQuery } from "../../lib/session"
import { ChangeEmailDialog } from "../auth/ChangeEmailDialog"
import { ChangePasswordDialog } from "../auth/ChangePasswordDialog"
import { TwoStepDialog } from "../auth/TwoStepDialog"

export function UserMenu() {
  const { data } = useQuery(meQuery())
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [changingPassword, setChangingPassword] = useState(false)
  const [changingEmail, setChangingEmail] = useState(false)
  const [twoStep, setTwoStep] = useState(false)

  async function logout() {
    try {
      await rpc.admin.auth.logout()
    } catch (error) {
      toast.error(toApiError(error).message)
      return
    }
    queryClient.clear()
    await navigate({ to: "/login" })
  }

  const name = data?.admin.name ?? ""
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="User menu"
          className="rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid"
        >
          <Avatar fallback={name.slice(0, 1).toUpperCase() || "?"} size="small" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{data?.admin.email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setChangingEmail(true)}>Change e-mail</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setChangingPassword(true)}>
            Change password
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setTwoStep(true)}>Two-step sign-in</DropdownMenuItem>
          <DropdownMenuItem onSelect={logout}>Log out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangeEmailDialog open={changingEmail} onOpenChange={setChangingEmail} />
      <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
      <TwoStepDialog open={twoStep} onOpenChange={setTwoStep} />
    </>
  )
}
