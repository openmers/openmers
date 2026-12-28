/** Product cards side by side: two on a phone, and on wider screens as many as the theme settings say. */
export const productGrid =
  "grid grid-cols-2 gap-6 md:grid-cols-[repeat(var(--product-columns-tablet),minmax(0,1fr))] lg:grid-cols-[repeat(var(--product-columns),minmax(0,1fr))]"
