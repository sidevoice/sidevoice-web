/* The pages of sidevoice.ai that Settings opens. The site speaks English at its root and the languages below under their own
 * prefix; an interface in any other language opens the English page. */
const SITE = "https://sidevoice.ai";
const TRANSLATED = ["es"];

export const sitePage = (page: "privacy" | "support", language: string) =>
  [SITE, ...(TRANSLATED.includes(language) ? [language] : []), page].join("/");
