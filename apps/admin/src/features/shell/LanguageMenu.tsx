import { LOCALES } from "@openmers/contract"
import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  toast,
} from "@openmers/ui"
import { LanguageLabel } from "../../components/LanguageLabel"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { showPanelIn } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"

/** The panel's language, kept on the account so it is the same on every device. */
export function LanguageMenu() {
  async function change(value: string) {
    const lang = LOCALES.find((item) => item === value)
    if (!lang) return
    try {
      await rpc.admin.auth.changeLanguage({ lang })
      showPanelIn(lang)
    } catch (error) {
      toast.error(toApiError(error).message)
    }
  }
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{m.language()}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup value={getLocale()} onValueChange={(value) => void change(value)}>
          {LOCALES.map((lang) => (
            <DropdownMenuRadioItem key={lang} value={lang} lang={lang}>
              <LanguageLabel code={lang} own />
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
