import {
  AZ,
  BG,
  BR,
  CN,
  CZ,
  DE,
  DK,
  EE,
  EG,
  ES,
  FI,
  FR,
  GB,
  GE,
  GR,
  HR,
  HU,
  ID,
  IL,
  IN,
  IR,
  IT,
  JP,
  KR,
  LT,
  LV,
  NL,
  NO,
  PL,
  PT,
  RO,
  RS,
  RU,
  SA,
  SE,
  SI,
  SK,
  TH,
  TR,
  UA,
  US,
  VN,
} from "country-flag-icons/react/3x2"
import { languageName, ownLanguageName } from "../lib/languages"

const flags = {
  ...{ AZ, BG, BR, CN, CZ, DE, DK, EE, EG, ES, FI, FR, GB, GE, GR, HR, HU, ID, IL, IN, IR },
  ...{ IT, JP, KR, LT, LV, NL, NO, PL, PT, RO, RS, RU, SA, SE, SI, SK, TH, TR, UA, US, VN },
}

/** The country named in the code (`en-GB`), else the one where the language is spoken most. */
function flagOf(code: string) {
  try {
    return flags[new Intl.Locale(code).maximize().region as keyof typeof flags]
  } catch {
    return undefined
  }
}

/** A language with its flag before it; one without a flag shows its name alone. `own`: in that language. */
export function LanguageLabel({ code, own = false }: { code: string; own?: boolean }) {
  const Flag = flagOf(code)
  return (
    <>
      {Flag ? <Flag aria-hidden className="size-4" /> : null}
      {own ? ownLanguageName(code) : languageName(code)}
    </>
  )
}
