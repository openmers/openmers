import { shop } from "@openmers/app"
import { Alert, Button, Text } from "@openmers/ui"
import { useCallback, useEffect, useState } from "react"

type Mine = { points: number; step: number; credit: number; spend: number; currency: string } | null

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

export default function MyPoints({ lang }: { lang: string }) {
  const t = lang.startsWith("tr") ? TEXTS.tr : TEXTS.en
  const [mine, setMine] = useState<Mine>()
  const [given, setGiven] = useState<number>()
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => shop.run("mine").then((found) => setMine(found as Mine)), [])
  useEffect(() => {
    load().catch((error: Error) => setProblem(error.message))
  }, [load])

  async function redeem() {
    setBusy(true)
    setProblem(undefined)
    try {
      setGiven(((await shop.run("redeem")) as { given: number }).given)
      await load()
    } catch (error) {
      setProblem((error as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const failed = problem ? <Alert variant="error">{problem}</Alert> : null
  if (mine === undefined) return failed ?? <Text>…</Text>
  if (mine === null) {
    return (
      <div className="flex flex-col items-start gap-3">
        <Text>{t.signIn}</Text>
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
      <Text weight="plus">{t.have(mine.points.toLocaleString(lang))}</Text>
      <Text size="small">{t.earn(money(mine.spend))}</Text>
      <Button disabled={busy || mine.points < mine.step} onClick={redeem}>
        {t.turn(mine.step.toLocaleString(lang), money(mine.credit))}
      </Button>
      {given ? <Alert variant="success">{t.done(money(given))}</Alert> : null}
      {failed}
    </div>
  )
}
