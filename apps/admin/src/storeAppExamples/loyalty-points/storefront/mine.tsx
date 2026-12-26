import { shop } from "@openmers/app"
import { Alert, Button } from "@openmers/shop-ui"
import { useState } from "react"
import type { Mine } from "../functions/mine"

const TEXTS = {
  en: {
    signIn: "Sign in to see your points.",
    toAccount: "Sign in",
    have: (points: string) => `You have ${points} points.`,
    earn: (spend: string) => `Every ${spend} you spend gives 1 point once the order is completed.`,
    turn: (step: string, credit: string) => `Turn ${step} points into ${credit} store credit`,
    done: (credit: string) => `${credit} is in your account. You can use it at checkout.`,
  },
  tr: {
    signIn: "Puanlarınızı görmek için giriş yapın.",
    toAccount: "Giriş yap",
    have: (points: string) => `${points} puanınız var.`,
    earn: (spend: string) => `Tamamlanan siparişlerde her ${spend} için 1 puan kazanırsınız.`,
    turn: (step: string, credit: string) => `${step} puanı ${credit} mağaza kredisine çevir`,
    done: (credit: string) => `${credit} hesabınıza eklendi. Ödeme adımında kullanabilirsiniz.`,
  },
}

export default function MyPoints({ lang, loaded }: { lang: string; loaded: Mine }) {
  const t = lang.startsWith("tr") ? TEXTS.tr : TEXTS.en
  const [mine, setMine] = useState(loaded)
  const [given, setGiven] = useState<number>()
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)

  async function redeem() {
    setBusy(true)
    setProblem(undefined)
    try {
      setGiven((await shop.run<{ given: number }>("redeem")).given)
      setMine(await shop.run<Mine>("mine"))
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const failed = problem ? <Alert variant="destructive">{problem}</Alert> : null
  if (mine === null) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p>{t.signIn}</p>
        <Button onClick={() => shop.open("/account/sign-in")}>{t.toAccount}</Button>
      </div>
    )
  }
  const { currency } = mine
  const money = (minor: number) => {
    const format = new Intl.NumberFormat(lang, { style: "currency", currency })
    return format.format(minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2))
  }
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="font-medium">{t.have(mine.points.toLocaleString(lang))}</p>
      <p className="text-sm">{t.earn(money(mine.spend))}</p>
      <Button disabled={busy || mine.points < mine.step} onClick={redeem}>
        {t.turn(mine.step.toLocaleString(lang), money(mine.credit))}
      </Button>
      {given ? <Alert role="status">{t.done(money(given))}</Alert> : null}
      {failed}
    </div>
  )
}
