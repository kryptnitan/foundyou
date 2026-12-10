/** 🇳🇬 from "NG" (regional indicator symbols). */
export function flag(code: string) {
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

import { COUNTRY_CODES } from "./constants";

/** Country list localized to `locale`, sorted by name. Call on the server. */
export function localizedCountries(locale: string) {
  const dn = new Intl.DisplayNames([locale], { type: "region" });
  return COUNTRY_CODES.map((code) => ({ code, name: dn.of(code) ?? code })).sort((a, b) =>
    a.name.localeCompare(b.name, locale),
  );
}
