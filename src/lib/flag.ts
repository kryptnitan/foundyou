import { COUNTRY_CODES } from "./constants";

/** Country list localized to `locale`, sorted by name. Call on the server. */
export function localizedCountries(locale: string) {
  const dn = new Intl.DisplayNames([locale], { type: "region" });
  return COUNTRY_CODES.map((code) => ({ code, name: dn.of(code) ?? code })).sort((a, b) =>
    a.name.localeCompare(b.name, locale),
  );
}
