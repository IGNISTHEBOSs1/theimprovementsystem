// src/lib/timezoneLookup.ts
import { WORLD_COUNTRIES, type CountryEntry } from "@/components/onboarding/countriesData";

export interface ResolvedTimezoneLocation {
  country: string;
  countryCode: string;
  timezone: string;
  utcOffset: string;
  coordinates: [number, number];
  cityLabel: string;
}

const EXACT_TIMEZONE_ALIASES: Record<string, string> = {
  "Asia/Calcutta": "IN",
  "Asia/Saigon": "VN",
  "Asia/Katmandu": "NP",
  "Asia/Chongqing": "CN",
  "Asia/Harbin": "CN",
  "Asia/Kashgar": "CN",
  "Asia/Urumqi": "CN",
  "Asia/Makassar": "ID",
  "Asia/Jayapura": "ID",
  "Asia/Pontianak": "ID",
  "Asia/Yekaterinburg": "RU",
  "Asia/Novosibirsk": "RU",
  "Asia/Vladivostok": "RU",
  "Asia/Omsk": "RU",
  "Asia/Krasnoyarsk": "RU",
  "Asia/Irkutsk": "RU",
  "Asia/Yakutsk": "RU",
  "Asia/Kamchatka": "RU",
  "Asia/Samara": "RU",
  "Europe/Samara": "RU",
  "Europe/Kaliningrad": "RU",
  "Europe/Kiev": "UA",
  "Europe/Belfast": "GB",
  "America/Los_Angeles": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Phoenix": "US",
  "America/Anchorage": "US",
  "America/Detroit": "US",
  "America/Boise": "US",
  "America/Juneau": "US",
  "America/Sitka": "US",
  "America/Nome": "US",
  "America/Adak": "US",
  "America/Menominee": "US",
  "Pacific/Honolulu": "US",
  "America/Vancouver": "CA",
  "America/Edmonton": "CA",
  "America/Winnipeg": "CA",
  "America/Halifax": "CA",
  "America/St_Johns": "CA",
  "America/Regina": "CA",
  "America/Moncton": "CA",
  "America/Whitehorse": "CA",
  "America/Yellowknife": "CA",
  "America/Dawson": "CA",
  "America/Fortaleza": "BR",
  "America/Recife": "BR",
  "America/Bahia": "BR",
  "America/Belem": "BR",
  "America/Manaus": "BR",
  "America/Cuiaba": "BR",
  "America/Porto_Velho": "BR",
  "America/Rio_Branco": "BR",
  "America/Maceio": "BR",
  "America/Campo_Grande": "BR",
  "America/Araguaina": "BR",
  "America/Boa_Vista": "BR",
  "America/Noronha": "BR",
  "America/Tijuana": "MX",
  "America/Monterrey": "MX",
  "America/Cancun": "MX",
  "America/Merida": "MX",
  "America/Chihuahua": "MX",
  "America/Mazatlan": "MX",
  "America/Hermosillo": "MX",
  "Pacific/Chatham": "NZ",
  "Atlantic/Canary": "ES",
  "Atlantic/Azores": "PT",
  "Atlantic/Madeira": "PT",
};

const PREFIX_COUNTRY_ALIASES: Array<[string, string]> = [
  ["America/Indiana/", "US"],
  ["America/Kentucky/", "US"],
  ["America/North_Dakota/", "US"],
  ["America/Argentina/", "AR"],
  ["Australia/", "AU"],
];

const COUNTRY_BY_CODE = new Map<string, CountryEntry>(
  WORLD_COUNTRIES.map((entry) => [entry.code.toUpperCase(), entry]),
);

export function formatTimezoneCity(timezone: string): string {
  const cleaned = (timezone || "").trim();
  if (!cleaned) return "UTC";
  const parts = cleaned.split("/");
  const leaf = parts[parts.length - 1] || cleaned;
  return leaf.replace(/_/g, " ");
}

export function formatUtcOffsetForTimezone(timezone: string, fallback = "UTC+0"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      timeZoneName: "shortOffset",
    }).formatToParts(new Date());
    const raw = parts.find((p) => p.type === "timeZoneName")?.value;
    if (!raw) return fallback;
    if (raw === "GMT" || raw === "UTC") return "UTC+0";
    return raw.replace(/^GMT/, "UTC");
  } catch {
    return fallback;
  }
}

export function findCountryForTimezone(timezone: string): CountryEntry | null {
  const tz = (timezone || "").trim();
  if (!tz) return null;

  const exact = WORLD_COUNTRIES.find((c) => c.timezone === tz);
  if (exact) return exact;

  const aliasCode = EXACT_TIMEZONE_ALIASES[tz];
  if (aliasCode) {
    return COUNTRY_BY_CODE.get(aliasCode) ?? null;
  }

  for (const [prefix, code] of PREFIX_COUNTRY_ALIASES) {
    if (tz.startsWith(prefix)) {
      return COUNTRY_BY_CODE.get(code) ?? null;
    }
  }

  return null;
}

export function resolveTimezoneLocation(rawTimezone?: string): ResolvedTimezoneLocation {
  let tz = (rawTimezone || "").trim();
  if (!tz) {
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    } catch {
      tz = "UTC";
    }
  }

  const matched = findCountryForTimezone(tz);
  const cityLabel = formatTimezoneCity(tz);
  const utcOffset = formatUtcOffsetForTimezone(tz, matched?.utcOffset ?? "UTC+0");

  if (matched) {
    return {
      country: matched.name,
      countryCode: matched.code,
      timezone: tz,
      utcOffset,
      coordinates: matched.coords,
      cityLabel,
    };
  }

  return {
    country: cityLabel,
    countryCode: "",
    timezone: tz,
    utcOffset,
    coordinates: [0, 0],
    cityLabel,
  };
}
