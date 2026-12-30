// Answers that take somebody off the list, in the languages shops write in.

/** Case, accents and punctuation aside. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("ı", "i")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

const STOP = new Set(
  "STOP,UNSUBSCRIBE,CANCEL,END,QUIT,DUR,DURDUR,İPTAL,RET,ÇIK,إيقاف,إلغاء,توقف"
    .split(",")
    .map(plain),
)

/** The whole answer has to be such a word, so "do not stop now" changes nothing. */
export const saysStop = (text: string) => STOP.has(plain(text))
