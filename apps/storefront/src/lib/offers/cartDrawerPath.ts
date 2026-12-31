/** Address of the cart's contents alone, for the drawer. */
export const cartDrawerPath = (lang: string, defaultLang: string) =>
  `${lang.toLowerCase() === defaultLang.toLowerCase() ? "" : `/${lang}`}/cart-drawer`
