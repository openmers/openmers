import { useEffect, useRef, useState } from "react"
import { getLocale } from "../../paraglide/runtime.js"

type Result = ArrayLike<ArrayLike<{ transcript: string }>>
type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((event: { results: Result }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  abort: () => void
  stop: () => void
}

/** The browser's own speech recognition, which not every browser has. */
const engine = () => {
  const { SpeechRecognition, webkitSpeechRecognition } = globalThis as {
    SpeechRecognition?: new () => Recognition
    webkitSpeechRecognition?: new () => Recognition
  }
  return SpeechRecognition ?? webkitSpeechRecognition
}

/** Writes what is said; `onRefused` when the browser gives no microphone. */
export function useDictation(onRefused: () => void) {
  const running = useRef<Recognition | null>(null)
  const [listening, setListening] = useState(false)
  useEffect(() => () => running.current?.abort(), [])

  /** `onText` gets all that was said since, again with every word. */
  function toggle(onText: (text: string) => void) {
    const Engine = engine()
    if (running.current || !Engine) {
      running.current?.stop()
      return
    }
    const listen = new Engine()
    listen.lang = getLocale()
    listen.interimResults = true
    listen.continuous = true
    listen.onresult = ({ results }) =>
      onText(Array.from(results, (result) => result[0]?.transcript ?? "").join(""))
    listen.onerror = ({ error }) => {
      if (error === "not-allowed" || error === "service-not-allowed") onRefused()
    }
    listen.onend = () => {
      running.current = null
      setListening(false)
    }
    running.current = listen
    setListening(true)
    listen.start()
  }
  return {
    supported: engine() !== undefined,
    listening,
    toggle,
    stop: () => running.current?.stop(),
  }
}
