// Detect the user's country from the device's IP address, so first-run
// onboarding can suggest it at the top of the country list. A plain
// network fetch — no new package, no permission prompt.
//
// Two free IP geolocation services, tried in order; both answer over
// HTTPS with no API key and return an ISO 3166-1 alpha-2 country code.
// ipwho.is is the primary (it answered reliably); ipapi.co is the
// fallback. If both fail, or the code is not in the app's country list
// (Israel is deliberately excluded — see src/data/countries.ts), the
// result is null and onboarding just shows the plain list.
import { countryName } from "../data/countries";

interface IpLookup {
  url: string;
  // Pull the ISO alpha-2 country code out of the service's JSON, or
  // undefined when the lookup failed (the services report failure in
  // the body, not with an HTTP error).
  code: (data: any) => string | undefined;
}

const LOOKUPS: IpLookup[] = [
  {
    url: "https://ipwho.is/",
    code: (data) => (data?.success === false ? undefined : data?.country_code),
  },
  {
    url: "https://ipapi.co/json/",
    code: (data) => (data?.error ? undefined : data?.country_code),
  },
];

// The user's country code (e.g. "FI"), or null when it could not be
// detected — no network, the lookup failed, or the code is not in the
// app's country list.
export async function detectCountryCode(): Promise<string | null> {
  for (const lookup of LOOKUPS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(lookup.url, { signal: controller.signal });
      if (!res.ok) continue;
      const data = await res.json();
      const code = lookup.code(data);
      if (typeof code === "string" && code.length === 2 && countryName(code.toUpperCase())) {
        return code.toUpperCase();
      }
    } catch {
      // No network, timed out, bad JSON — try the next service.
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}
