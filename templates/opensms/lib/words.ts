import type { AppStore } from "@openmers/app"

/** What the functions say themselves; it reaches the page, the message log of the shop and the owners' mail. */
const WORDS = {
  login: [
    "{name} does not accept the keys. Check them, and that API access is on in its panel and not limited to other IP addresses.",
    "{name} anahtarları kabul etmedi. Anahtarları, panelde API erişiminin açık olduğunu ve başka IP adresleriyle sınırlanmadığını kontrol edin.",
  ],
  credit: ["There is no credit left at {name}.", "{name} hesabınızda bakiye kalmadı."],
  sender: ["{name} has not approved this sender name.", "{name} bu gönderici adını onaylamamış."],
  iys: [
    "Advertising needs İYS to be set up in your {name} account.",
    "Reklam mesajı için {name} hesabınızda İYS ayarının tamamlanması gerekiyor.",
  ],
  number: ["This number cannot get the message.", "Bu numaraya mesaj gönderilemiyor."],
  text: ["The text is empty or too long.", "Mesaj metni boş ya da çok uzun."],
  busy: ["{name} is busy; it is tried again.", "{name} şu anda yoğun, yeniden denenecek."],
  other: ["{name} answered with code {code}.", "{name} {code} koduyla yanıt verdi."],
  unset: ["OpenSMS is not set up yet.", "OpenSMS henüz kurulmadı."],
  phone: [
    "Write a mobile number, e.g. 0555 111 22 33 or +49 151 1234567.",
    "Bir cep telefonu numarası yazın, örneğin 0555 111 22 33.",
  ],
  test: ["OpenSMS works. This is a test message.", "OpenSMS çalışıyor. Bu bir deneme mesajıdır."],
} as const

export async function say(
  store: AppStore,
  word: keyof typeof WORDS,
  values: Record<string, string> = {},
): Promise<string> {
  const { lang } = await store("shop")
  const text: string = WORDS[word][lang.startsWith("tr") ? 1 : 0]
  return text.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "")
}
