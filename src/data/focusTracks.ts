// Focus music tracks. Tracks now come from the Pixabay API (see
// utils/focusMusic) — this list stays as the place for local tracks added
// later. Each track needs a title and an audio source (a local file or a URL).
export interface FocusTrack {
  id: string;
  title: string;
  artist?: string;
  /** Local audio file (require(...)) or a remote URL. */
  source: string;
}

export const focusTracks: FocusTrack[] = [];
