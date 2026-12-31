import type { z } from "zod"
import { popupConfig } from "./popup"
import { say, type Texts } from "./texts"

type Look = Partial<z.input<typeof popupConfig>>
type Template = {
  id: string
  /** Dark enough for white letters. */
  accent: string
  name: Texts
  hint: Texts
  heading: Texts
  text: Texts
  button?: Texts
  decline?: Texts
  make: (lang: string) => Look
}

const NO: Texts = ["No, thanks", "Hayır, teşekkürler", "لا، شكرًا"]
const percent = (n: number): Texts => [`${n}% off`, `%${n} indirim`, `خصم ${n}%`]
const FREE: Texts = ["Free shipping", "Ücretsiz kargo", "شحن مجاني"]
const LUCK: Texts = ["Next time", "Bir dahaki sefere", "في المرة القادمة"]

const TEMPLATES: readonly Template[] = [
  {
    id: "welcome",
    accent: "#0f766e",
    name: ["Welcome discount", "Hoş geldin indirimi", "خصم ترحيبي"],
    hint: [
      "A code for the first order in return for an e-mail address.",
      "E-postasını bırakana ilk sipariş için indirim kodu.",
      "رمز للطلب الأول مقابل البريد الإلكتروني.",
    ],
    heading: ["10% off your first order", "İlk siparişine %10 indirim", "خصم 10% على طلبك الأول"],
    text: [
      "Leave your e-mail and the code is yours.",
      "E-postanı bırak, kodun hemen gelsin.",
      "اترك بريدك الإلكتروني واحصل على الرمز.",
    ],
    button: ["Get my code", "Kodumu al", "احصل على رمزي"],
    decline: NO,
    make: (lang) => ({
      teaser: true,
      teaserText: say(lang, percent(10)),
      codePrefix: "HI",
      codeDays: 14,
    }),
  },
  {
    id: "newsletter",
    accent: "#1d4ed8",
    name: ["Newsletter", "E-bülten", "النشرة البريدية"],
    hint: [
      "A small window in the corner that collects sign-ups.",
      "Köşede açılan, e-bülten kaydı toplayan küçük pencere.",
      "نافذة صغيرة في الزاوية تجمع الاشتراكات.",
    ],
    heading: ["Be the first to know", "İlk sen haberdar ol", "كن أول من يعلم"],
    text: [
      "New arrivals and offers, now and then.",
      "Yeni ürünler ve fırsatlar, ara sıra.",
      "وصل حديثًا وعروض من حين لآخر.",
    ],
    button: ["Sign me up", "Kaydet", "اشترك"],
    make: () => ({ reward: "none", place: "corner", size: "small", onScroll: 40, reminder: false }),
  },
  {
    id: "wheel",
    accent: "#7c3aed",
    name: ["Wheel of fortune", "Çarkıfelek", "عجلة الحظ"],
    hint: [
      "Visitors spin for a prize. You set each slice and its chance.",
      "Ziyaretçi çevirir, kazanır. Dilimleri ve şanslarını siz belirlersiniz.",
      "يدير الزائر العجلة ليربح، وأنت تحدد الشرائح وفرصها.",
    ],
    heading: ["Spin and win", "Çevir, kazan", "أدِر العجلة واربح"],
    text: [
      "One spin per person. What will it be?",
      "Kişi başı bir çevirme hakkı var. Bakalım ne çıkacak?",
      "دورة واحدة لكل شخص. ماذا ستربح؟",
    ],
    button: ["Spin", "Çevir", "أدِر"],
    decline: NO,
    make: (lang) => ({
      type: "wheel",
      size: "large",
      codePrefix: "WIN",
      codeDays: 7,
      prizes: [
        { label: say(lang, percent(5)), bp: 500, weight: 35 },
        { label: say(lang, LUCK), reward: "none", weight: 20 },
        { label: say(lang, percent(10)), bp: 1000, weight: 25 },
        { label: say(lang, FREE), reward: "shipping", weight: 10 },
        { label: say(lang, percent(15)), bp: 1500, weight: 8 },
        { label: say(lang, percent(25)), bp: 2500, weight: 2 },
      ],
    }),
  },
  {
    id: "scratch",
    accent: "#b45309",
    name: ["Scratch card", "Kazı kazan", "بطاقة الخدش"],
    hint: [
      "The discount hides under a card that is scratched open.",
      "İndirim, kazınan kartın altında saklı.",
      "الخصم مخفي تحت بطاقة تُخدش.",
    ],
    heading: ["Scratch your discount free", "İndirimini kazı", "اخدش واكتشف خصمك"],
    text: [
      "Enter your e-mail, then scratch the card.",
      "E-postanı yaz, sonra kartı kazı.",
      "أدخل بريدك ثم اخدش البطاقة.",
    ],
    button: ["Get my card", "Kartımı al", "احصل على بطاقتي"],
    make: () => ({ type: "scratch", codeDays: 7 }),
  },
  {
    id: "added",
    accent: "#15803d",
    name: ["After adding to the cart", "Sepete ekleyince öneri", "بعد الإضافة إلى السلة"],
    hint: [
      "Suggests matching products once something is in the cart.",
      "Sepete ürün eklenince yanına yakışanları önerir.",
      "يقترح منتجات مناسبة بعد الإضافة إلى السلة.",
    ],
    heading: ["Goes well with it", "Yanına yakışır", "يناسبه"],
    text: ["", "", ""],
    make: () => ({ type: "products", afterSeconds: null, onAdd: true, again: "visit" }),
  },
  {
    id: "exit",
    accent: "#be123c",
    name: ["Before they leave", "Çıkmadan önce", "قبل المغادرة"],
    hint: [
      "A last discount with a countdown for those about to leave.",
      "Çıkmak üzere olana geri sayımlı son bir indirim.",
      "خصم أخير بعدّ تنازلي لمن يوشك على المغادرة.",
    ],
    heading: ["Wait, here is 10% off", "Dur, %10 indirimin var", "انتظر، لديك خصم 10%"],
    text: [
      "It is yours for the next minutes.",
      "Birkaç dakika daha senin.",
      "إنه لك لدقائق قليلة.",
    ],
    button: ["Get my code", "Kodumu al", "احصل على رمزي"],
    decline: NO,
    make: () => ({
      afterSeconds: null,
      onExit: true,
      countdown: { kind: "visitor", minutes: 15 },
      codeDays: 1,
    }),
  },
  {
    id: "quiz",
    accent: "#6d28d9",
    name: ["Find the right one", "Doğru ürünü bul", "اعثر على المناسب"],
    hint: [
      "One question that leads to the right page.",
      "Tek soruyla ziyaretçiyi doğru sayfaya götürür.",
      "سؤال واحد يقود إلى الصفحة المناسبة.",
    ],
    heading: ["What are you looking for?", "Ne arıyorsun?", "عمّ تبحث؟"],
    text: ["We take you there.", "Seni oraya götürelim.", "سنأخذك إليه."],
    make: (lang) => ({
      type: "quiz",
      answers: [
        { text: say(lang, ["Something for me", "Kendime bir şey", "شيء لي"]) },
        { text: say(lang, ["A gift", "Bir hediye", "هدية"]) },
        { text: say(lang, ["Just looking", "Sadece bakıyorum", "أتصفح فقط"]) },
      ],
    }),
  },
  {
    id: "member",
    accent: "#0e7490",
    name: ["Become a member", "Üye ol", "كن عضوًا"],
    hint: [
      "Tells why an account is worth it and leads to sign-up.",
      "Üyeliğin faydasını anlatır, üyelik sayfasına götürür.",
      "يوضح فائدة الحساب ويقود إلى التسجيل.",
    ],
    heading: ["Members shop faster", "Üyeler daha hızlı alışveriş yapar", "الأعضاء يتسوقون أسرع"],
    text: [
      "Your orders, addresses and favourites in one place.",
      "Siparişlerin, adreslerin ve favorilerin tek yerde.",
      "طلباتك وعناوينك ومفضلتك في مكان واحد.",
    ],
    button: ["Create an account", "Hesap oluştur", "أنشئ حسابًا"],
    decline: NO,
    make: () => ({ type: "message", buttonHref: "/account/sign-up" }),
  },
  {
    id: "announcement",
    accent: "#a21caf",
    name: ["Announcement", "Duyuru", "إعلان"],
    hint: [
      "News with a picture and a button, such as a new season.",
      "Yeni sezon gibi haberler için resimli, düğmeli duyuru.",
      "خبر بصورة وزر، مثل موسم جديد.",
    ],
    heading: ["The new season is here", "Yeni sezon geldi", "وصل الموسم الجديد"],
    text: ["Have a look before it is gone.", "Tükenmeden göz at.", "ألقِ نظرة قبل نفادها."],
    button: ["Take a look", "Göz at", "ألقِ نظرة"],
    make: () => ({ type: "message", buttonHref: "/", imagePlace: "top" }),
  },
  {
    id: "age",
    accent: "#1f2937",
    name: ["Age question", "Yaş sorusu", "سؤال العمر"],
    hint: [
      "Asks the age before the shop is shown.",
      "Mağaza açılmadan önce yaşı sorar.",
      "يسأل عن العمر قبل عرض المتجر.",
    ],
    heading: ["Are you old enough?", "Yaşın uygun mu?", "هل عمرك مناسب؟"],
    text: [
      "This shop is for people aged 18 and over.",
      "Bu mağaza 18 yaş ve üzeri içindir.",
      "هذا المتجر لمن هم في سن 18 فأكثر.",
    ],
    button: ["Yes, I am", "Evet, uygun", "نعم"],
    decline: ["No", "Hayır", "لا"],
    make: () => ({ type: "age", afterSeconds: 0, again: "days", againDays: 30, place: "full" }),
  },
]

/** Ready pop-ups to start from. */
export const popupTemplates = (lang: string) =>
  TEMPLATES.map(({ id, accent, name, hint, heading, text, button, decline, make }) => ({
    id,
    name: say(lang, name),
    hint: say(lang, hint),
    config: popupConfig.parse({
      accent,
      accentText: "#ffffff",
      heading: say(lang, heading),
      text: say(lang, text),
      ...(button ? { buttonLabel: say(lang, button) } : {}),
      ...(decline ? { declineLabel: say(lang, decline) } : {}),
      ...make(lang),
    }),
  }))
