// Local phone number → E.164 (`+905551112233`), the only form stored. Buyers type the number the way
// they dial it at home; couriers and SMS providers need the country code.

/** ITU calling codes by country; territories without a number plan of their own are left out. */
const CODES =
  "1:AG,AI,AS,BB,BM,BS,CA,DM,DO,GD,GU,JM,KN,KY,LC,MP,MS,PR,SX,TC,TT,US,VC,VG,VI 7:KZ,RU 20:EG 27:ZA " +
  "30:GR 31:NL 32:BE 33:FR 34:ES 36:HU 39:IT,VA 40:RO 41:CH 43:AT 44:GB,GG,IM,JE 45:DK 46:SE 47:NO,SJ " +
  "48:PL 49:DE 51:PE 52:MX 53:CU 54:AR 55:BR 56:CL 57:CO 58:VE 60:MY 61:AU,CC,CX 62:ID 63:PH 64:NZ " +
  "65:SG 66:TH 81:JP 82:KR 84:VN 86:CN 90:TR 91:IN 92:PK 93:AF 94:LK 95:MM 98:IR 211:SS 212:EH,MA " +
  "213:DZ 216:TN 218:LY 220:GM 221:SN 222:MR 223:ML 224:GN 225:CI 226:BF 227:NE 228:TG 229:BJ 230:MU " +
  "231:LR 232:SL 233:GH 234:NG 235:TD 236:CF 237:CM 238:CV 239:ST 240:GQ 241:GA 242:CG 243:CD 244:AO " +
  "245:GW 246:IO 248:SC 249:SD 250:RW 251:ET 252:SO 253:DJ 254:KE 255:TZ 256:UG 257:BI 258:MZ 260:ZM " +
  "261:MG 262:RE,YT 263:ZW 264:NA 265:MW 266:LS 267:BW 268:SZ 269:KM 290:SH 291:ER 297:AW 298:FO " +
  "299:GL 350:GI 351:PT 352:LU 353:IE 354:IS 355:AL 356:MT 357:CY 358:AX,FI 359:BG 370:LT 371:LV " +
  "372:EE 373:MD 374:AM 375:BY 376:AD 377:MC 378:SM 380:UA 381:RS 382:ME 385:HR 386:SI 387:BA 389:MK " +
  "420:CZ 421:SK 423:LI 500:FK,GS 501:BZ 502:GT 503:SV 504:HN 505:NI 506:CR 507:PA 508:PM 509:HT " +
  "590:BL,GP,MF 591:BO 592:GY 593:EC 594:GF 595:PY 596:MQ 597:SR 598:UY 599:BQ,CW 670:TL 672:NF " +
  "673:BN 674:NR 675:PG 676:TO 677:SB 678:VU 679:FJ 680:PW 681:WF 682:CK 683:NU 685:WS 686:KI 687:NC " +
  "688:TV 689:PF 690:TK 691:FM 692:MH 850:KP 852:HK 853:MO 855:KH 856:LA 880:BD 886:TW 960:MV 961:LB " +
  "962:JO 963:SY 964:IQ 965:KW 966:SA 967:YE 968:OM 970:PS 971:AE 972:IL 973:BH 974:QA 975:BT 976:MN " +
  "977:NP 992:TJ 993:TM 994:AZ 995:GE 996:KG 998:UZ"

const CODE_OF = new Map(
  CODES.split(" ").flatMap((entry) => {
    const [code = "", countries = ""] = entry.split(":")
    return countries.split(",").map((country) => [country, code] as const)
  }),
)

/** The leading 0 is part of the number there, not a prefix for dialling at home. */
const KEEPS_ZERO = new Set(["BJ", "CG", "CI", "IT", "SM", "VA"])

/** Prefix dialled before a number inside the country, where it is not a plain 0. */
const TRUNK: Readonly<Record<string, RegExp>> = {
  BY: /^80?(?=\d{9}$)/,
  HU: /^06/,
  KZ: /^8(?=\d{10}$)/,
  LT: /^[08](?=\d{8}$)/,
  RU: /^8(?=\d{10}$)/,
}

/**
 * Reads what was typed with the address country. Anything that is not a phone number, or a local one
 * of a country without a known code, comes back as typed so that validation can refuse it.
 */
export function toE164(raw: string, country: string): string {
  const typed = raw.trim()
  if (!/^\+?[\d\s().\-/]+$/.test(typed)) return typed
  const code = CODE_OF.get(country.trim().toUpperCase())
  const digits = typed.replace(/\D/g, "")
  const national = (rest: string) =>
    KEEPS_ZERO.has(country.trim().toUpperCase())
      ? rest
      : rest.replace(TRUNK[country.trim().toUpperCase()] ?? /^0/, "")
  if (typed.startsWith("+") || digits.startsWith("00")) {
    const full = typed.startsWith("+") ? digits : digits.slice(2)
    // "+90 (0)555 …": the home prefix is often left in
    return code && full.startsWith(code)
      ? `+${code}${national(full.slice(code.length))}`
      : `+${full}`
  }
  if (!code) return typed
  // the country code without its plus; a home number is never that long
  if (digits.startsWith(code) && digits.length - code.length >= 10) return `+${digits}`
  return `+${code}${national(digits)}`
}
