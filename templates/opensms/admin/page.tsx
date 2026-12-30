import { type AppRecord, shop } from "@openmers/app"
import {
  Alert,
  Button,
  Heading,
  RadioGroup,
  RadioGroupChoiceBox,
  StatusBadge,
  Text,
  toast,
} from "@openmers/ui"
import { useState } from "react"
import type { Account, State } from "../functions/state"
import type { LogEntry, ProviderId } from "../lib/types"
import { Log } from "./Log"
import { Sender } from "./Sender"
import { Step } from "./Step"
import { Test } from "./Test"
import { useWords, WordsContext, wordsIn } from "./words"

export default function Page({ loaded }: { loaded: State }) {
  const [state, setState] = useState(loaded)
  const { settings, accounts, lang } = state
  const words = wordsIn(lang)
  const [chosen, setChosen] = useState(
    settings?.provider ?? accounts.find(({ hasKeys }) => hasKeys)?.id ?? "iletimerkezi",
  )
  const account = accounts.find(({ id }) => id === chosen)
  const works = account?.hasKeys === true && account.problem === null
  /** Set up with the provider that is chosen here. */
  const running = settings?.provider === chosen ? settings : null

  const reload = async () => setState(await shop.run<State>("state"))
  const reloadLog = async () => {
    const log = await shop.run<AppRecord<LogEntry>[]>("log")
    setState((now) => ({ ...now, log }))
  }
  async function stop() {
    try {
      await shop.run("save", null)
      await reload()
      toast.success(words.stopped)
    } catch (error) {
      toast.error((error as Error).message)
    }
  }

  return (
    <WordsContext value={words}>
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <Heading level="h1">OpenSMS</Heading>
            <Text size="small" className="text-muted-foreground">
              {words.hint}
            </Text>
          </div>
          <StatusBadge color={settings ? "green" : "grey"}>
            {settings ? words.on : words.off}
          </StatusBadge>
          {settings ? (
            <Button variant="secondary" size="small" onClick={stop}>
              {words.stop}
            </Button>
          ) : null}
        </div>
        <Step n={1} done={works} title={words.provider}>
          <RadioGroup
            aria-label={words.provider}
            className="grid gap-3 sm:grid-cols-2"
            value={chosen}
            onValueChange={(value) => setChosen(value as ProviderId)}
          >
            {accounts.map(({ id, name }) => (
              <RadioGroupChoiceBox key={id} value={id} label={name} description={words[id]} />
            ))}
          </RadioGroup>
        </Step>
        {account ? (
          <Step n={2} done={works} title={words.connect}>
            <Connect account={account} />
          </Step>
        ) : null}
        {account && works ? (
          <>
            <Step n={3} done={running !== null} title={words.sender}>
              <Sender key={chosen} account={account} settings={running} onSaved={reload} />
            </Step>
            {running ? (
              <Step n={4} done={false} title={words.test}>
                <Test onSent={reloadLog} />
              </Step>
            ) : null}
          </>
        ) : null}
        <Log entries={state.log} lang={lang} />
      </div>
    </WordsContext>
  )
}

/** The keys are typed into a page of the shop itself, as an app never sees them. */
function Connect({ account }: { account: Account }) {
  const words = useWords()
  const { id, hasKeys, problem, balance } = account
  const works = hasKeys && problem === null
  return (
    <>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      {works ? (
        <Text size="small">
          {words.keysIn}
          {balance ? ` · ${words.left.replace("{balance}", balance)}` : null}
        </Text>
      ) : (
        <ol className="flex list-decimal flex-col gap-1 ps-5 text-sm">
          {words[`${id}Steps`].map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      <div>
        <Button variant={works ? "secondary" : "primary"} onClick={() => shop.open("/keys")}>
          {works ? words.changeKeys : words.enterKeys}
        </Button>
      </div>
    </>
  )
}
