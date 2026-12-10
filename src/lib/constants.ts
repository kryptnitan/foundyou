export const MODES = ["friends", "dating", "talk"] as const;
export type Mode = (typeof MODES)[number];

export const INTERESTS = [
  "music", "movies", "gaming", "anime", "books", "sports", "football", "fitness",
  "travel", "food", "cooking", "art", "photography", "fashion", "tech", "crypto",
  "business", "science", "nature", "pets", "memes", "faith", "languages", "mentalHealth",
] as const;
export type Interest = (typeof INTERESTS)[number];
export const MAX_INTERESTS = 8;

/** ISO 639-1 codes. */
export const LANGUAGE_CODES = [
  "en", "fr", "es", "pt", "ar", "hi", "yo", "ig", "ha", "sw", "zu", "am", "de", "it",
  "nl", "ru", "uk", "pl", "tr", "fa", "ur", "bn", "ta", "te", "pa", "zh", "ja", "ko",
  "vi", "th", "id", "ms", "tl", "he", "el", "ro", "sv",
] as const;
export const MAX_LANGUAGES = 5;

/** Endonyms (each language in its own script) so speakers spot theirs instantly. */
export const LANGUAGE_NAMES: Record<(typeof LANGUAGE_CODES)[number], string> = {
  "en": "English",
  "fr": "Français",
  "es": "Español",
  "pt": "Português",
  "ar": "العربية",
  "hi": "हिन्दी",
  "yo": "Yorùbá",
  "ig": "Igbo",
  "ha": "Hausa",
  "sw": "Kiswahili",
  "zu": "isiZulu",
  "am": "አማርኛ",
  "de": "Deutsch",
  "it": "Italiano",
  "nl": "Nederlands",
  "ru": "Русский",
  "uk": "Українська",
  "pl": "Polski",
  "tr": "Türkçe",
  "fa": "فارسی",
  "ur": "اردو",
  "bn": "বাংলা",
  "ta": "தமிழ்",
  "te": "తెలుగు",
  "pa": "ਪੰਜਾਬੀ",
  "zh": "中文",
  "ja": "日本語",
  "ko": "한국어",
  "vi": "Tiếng Việt",
  "th": "ไทย",
  "id": "Bahasa Indonesia",
  "ms": "Bahasa Melayu",
  "tl": "Tagalog",
  "he": "עברית",
  "el": "Ελληνικά",
  "ro": "Română",
  "sv": "Svenska"
};


export const AVATAR_EMOJIS = [
  "🙂", "😎", "🤠", "🥳", "😺", "🐶", "🦊", "🐼", "🐸", "🦁", "🐙", "🦄",
  "🌻", "🌈", "🔥", "⚡", "🌙", "⭐", "🍕", "🍩", "🎧", "🎮", "📚", "⚽",
] as const;

export const AVATAR_COLORS = ["sunshine", "rose", "sky", "mint", "coral", "tangerine"] as const;
export type AvatarColor = (typeof AVATAR_COLORS)[number];

export const GENDERS = ["woman", "man", "nonbinary", "other", "unspecified"] as const;
export type Gender = (typeof GENDERS)[number];

export const USERNAME_COOLDOWN_DAYS = 30;
export const MIN_AGE = 18;

export const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "foundyou", "support", "help", "mod", "moderator", "system",
  "root", "staff", "official", "security", "null", "undefined", "api", "me", "you",
]);

/** ISO 3166-1 alpha-2 codes; names come from Intl.DisplayNames in the viewer's language. */
export const COUNTRY_CODES = ["AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AS", "AT", "AU", "AW", "AX", "AZ", "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BN", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY", "BZ", "CA", "CC", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN", "CO", "CR", "CU", "CV", "CW", "CX", "CY", "CZ", "DE", "DJ", "DK", "DM", "DO", "DZ", "EC", "EE", "EG", "EH", "ER", "ES", "ET", "FI", "FJ", "FK", "FM", "FO", "FR", "GA", "GB", "GD", "GE", "GF", "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY", "HK", "HM", "HN", "HR", "HT", "HU", "ID", "IE", "IL", "IM", "IN", "IO", "IQ", "IR", "IS", "IT", "JE", "JM", "JO", "JP", "KE", "KG", "KH", "KI", "KM", "KN", "KP", "KR", "KW", "KY", "KZ", "LA", "LB", "LC", "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY", "MA", "MC", "MD", "ME", "MF", "MG", "MH", "MK", "ML", "MM", "MN", "MO", "MP", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MY", "MZ", "NA", "NC", "NE", "NF", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ", "OM", "PA", "PE", "PF", "PG", "PH", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PW", "PY", "QA", "RE", "RO", "RS", "RU", "RW", "SA", "SB", "SC", "SD", "SE", "SG", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS", "ST", "SV", "SX", "SY", "SZ", "TC", "TD", "TF", "TG", "TH", "TJ", "TK", "TL", "TM", "TN", "TO", "TR", "TT", "TV", "TW", "TZ", "UA", "UG", "UM", "US", "UY", "UZ", "VA", "VC", "VE", "VG", "VI", "VN", "VU", "WF", "WS", "XK", "YE", "YT", "ZA", "ZM", "ZW"] as const;
