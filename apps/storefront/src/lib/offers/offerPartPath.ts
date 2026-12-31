/** Address of a previewed sales tool alone, without the page around it. */
export const offerPartPath = (lang: string, defaultLang: string) =>
  `${lang.toLowerCase() === defaultLang.toLowerCase() ? "" : `/${lang}`}/offer-part`
