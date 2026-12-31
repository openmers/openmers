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
import { KeyRound, LogOut, Mail, ShieldCheck } from "@openmers/ui/icons"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { meQuery } from "../../lib/session"
import { m } from "../../paraglide/messages.js"
import { ChangeEmailDialog } from "../auth/ChangeEmailDialog"
import { ChangePasswordDialog } from "../auth/ChangePasswordDialog"
import { TwoStepDialog } from "../auth/TwoStepDialog"
import { LanguageMenu } from "./LanguageMenu"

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
          aria-label={m.user_menu()}
          className="rounded-lg outline-none focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid"
        >
          <Avatar fallback={name.slice(0, 1).toUpperCase() || "?"} size="small" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{data?.admin.email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setChangingEmail(true)}>
            <Mail aria-hidden />
            {m.change_e_mail()}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setChangingPassword(true)}>
            <KeyRound aria-hidden />
            {m.change_password()}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setTwoStep(true)}>
            <ShieldCheck aria-hidden />
            {m.two_step_sign_in()}
          </DropdownMenuItem>
          <LanguageMenu />
          <DropdownMenuItem onSelect={logout}>
            <LogOut aria-hidden />
            {m.log_out()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangeEmailDialog open={changingEmail} onOpenChange={setChangingEmail} />
      <ChangePasswordDialog open={changingPassword} onOpenChange={setChangingPassword} />
      <TwoStepDialog open={twoStep} onOpenChange={setTwoStep} />
    </>
  )
}
