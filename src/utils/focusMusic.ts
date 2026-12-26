// Focus music from the Pixabay API (free).
//
// The API key lives in the project's .env file as
// EXPO_PUBLIC_PIXABAY_API_KEY (never in app.json and never committed —
// .env is in .gitignore). Expo inlines EXPO_PUBLIC_ variables into the
// app when the dev server starts, so the key is read from process.env.
// Until the key is set, the player shows a friendly message and stays empty.
//
// Pixabay's audio endpoint returns hits with a direct audio URL, a title
// and a duration. The exact field names have varied, so the audio URL and
// title are picked defensively from the fields Pixabay has used.

import type { FocusTrack } from "../data/focusTracks";

const PIXABAY_AUDIO_URL = "https://pixabay.com/api/audio/";

// Search terms for a mix of focus/ambient music. A few are fetched in
// parallel and mixed, so the player has variety instead of one search.
const FOCUS_QUERIES = ["ambient", "lofi", "meditation", "rain"];
const PER_PAGE = 8;
const MAX_TRACKS = 20;

export function getPixabayApiKey(): string {
  return (process.env.EXPO_PUBLIC_PIXABAY_API_KEY ?? "").trim();
}

type PixabayHit = Record<string, unknown>;

function audioUrlOf(hit: PixabayHit): string | null {
  const candidates = [
    hit.download_url,
    hit.preview_url,
    hit.previewURL,
    hit.downloadURL,
    hit.audio,
    hit.url,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.startsWith("http")) return c;
  }
  return null;
}

function titleOf(hit: PixabayHit): string {
  if (typeof hit.title === "string" && hit.title.trim()) return hit.title.trim();
  if (typeof hit.name === "string" && hit.name.trim()) return hit.name.trim();
  if (typeof hit.tags === "string") {
    const first = hit.tags.split(",")[0]?.trim();
    if (first) return first;
  }
  return "Focus music";
}

function artistOf(hit: PixabayHit): string | undefined {
  return typeof hit.user === "string" && hit.user.trim() ? hit.user.trim() : undefined;
}

function toFocusTrack(hit: PixabayHit): FocusTrack | null {
  const url = audioUrlOf(hit);
  if (!url) return null;
  const id = typeof hit.id === "number" || typeof hit.id === "string" ? String(hit.id) : url;
  return { id: `pixabay-${id}`, title: titleOf(hit), artist: artistOf(hit), source: url };
}

async function fetchQuery(key: string, q: string): Promise<FocusTrack[]> {
  const url =
    `${PIXABAY_AUDIO_URL}?key=${encodeURIComponent(key)}` +
    `&q=${encodeURIComponent(q)}&per_page=${PER_PAGE}&safesearch=true`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Pixabay request failed (${res.status})`);
  const data = (await res.json()) as { hits?: PixabayHit[] };
  const hits = Array.isArray(data.hits) ? data.hits : [];
  return hits.map(toFocusTrack).filter((t): t is FocusTrack => t !== null);
}

// Fetch a mix of focus tracks from Pixabay. Throws on a network or API
// error (the caller shows an error state); returns an empty list only
// when Pixabay genuinely has no matching tracks, or when no API key is set.
export async function fetchFocusTracks(): Promise<FocusTrack[]> {
  const key = getPixabayApiKey();
  if (!key) return [];
  const results = await Promise.all(FOCUS_QUERIES.map((q) => fetchQuery(key, q)));
  const seen = new Set<string>();
  const mixed: FocusTrack[] = [];
  for (const track of results.flat()) {
    if (seen.has(track.id)) continue;
    seen.add(track.id);
    mixed.push(track);
  }
  // Shuffle so the mix is not grouped by search term.
  for (let i = mixed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j], mixed[i]];
  }
  return mixed.slice(0, MAX_TRACKS);
}
