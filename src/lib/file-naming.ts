/**
 * Structured File Naming Utility for VoiceScribe
 *
 * Format: {character}-{type}-{01..20}-{3char}
 * Examples:
 *   - Studio raw audio : arya-raw-02-H2c
 *   - Merged audio     : arya-merger-03-hst
 *   - Cleaned audio    : arya-clean-04-hs2
 *   - Raw SRT          : arya-srtraw-01-h4r
 *   - Cleaned SRT      : arya-srtclean-02-h2d
 *   - Voiceline text   : arya-txt-01-H2c
 */

export type FileStage = "raw" | "merger" | "clean" | "srtraw" | "srtclean" | "txt";
export type MediaKind = "audio" | "srt" | "text";

const SEQ_STORAGE_KEYS: Record<MediaKind, string> = {
  audio: "voicescribe.seq.audio.v1",
  srt: "voicescribe.seq.srt.v1",
  text: "voicescribe.seq.text.v1",
};

const CODE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
const STRUCTURED_RE = /^([a-z0-9]+)-(raw|merger|clean|srtraw|srtclean|txt)-(\d{2})-([A-Za-z0-9]{3})(?:\.[^.]+)?$/i;
const HONORIFICS = new Set(["prof", "dr", "mr", "ms", "mrs", "sir", "madam", "shri", "smt"]);

export function stripFileExtension(name: string): string {
  return name.replace(/\.[^/.]+$/, "");
}

export function sanitizeFileBaseName(name: string, fallback = "untitled"): string {
  const cleaned = stripFileExtension(name.trim())
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || fallback;
}

export function replaceExtension(filename: string, newBaseName: string, defaultExt = ""): string {
  const match = filename.match(/(\.[^/.]+)$/);
  const ext = match ? match[1] : defaultExt ? `.${defaultExt.replace(/^\./, "")}` : "";
  return `${sanitizeFileBaseName(newBaseName)}${ext}`;
}

export function getMediaKindForStage(stage: FileStage): MediaKind {
  if (stage === "txt") return "text";
  return stage === "srtraw" || stage === "srtclean" ? "srt" : "audio";
}

export function isStructuredName(filenameOrBase: string): boolean {
  return STRUCTURED_RE.test(filenameOrBase.trim());
}

/**
 * Extracts a clean lowercase character slug from an existing structured filename
 * or from the active persona.
 */
export function getCharacterSlug(opts?: {
  sourceFilename?: string | null;
  persona?: { id?: string; name?: string } | null;
}): string {
  const source = opts?.sourceFilename?.trim();
  if (source) {
    const m = source.match(STRUCTURED_RE);
    if (m && m[1]) {
      return m[1].toLowerCase();
    }
  }

  const persona = opts?.persona;
  if (persona) {
    const id = (persona.id || "").trim().toLowerCase();
    if (id && !id.startsWith("custom_") && !id.startsWith("persona_")) {
      const cleanId = id.replace(/[^a-z0-9]/g, "");
      if (cleanId) return cleanId;
    }

    if (persona.name) {
      const words = persona.name
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, " ")
        .split(/\s+/)
        .filter(Boolean);
      const meaningful = words.filter((w) => !HONORIFICS.has(w));
      const pick = meaningful[0] || words[0];
      if (pick) return pick;
    }
  }

  return "voice";
}

/**
 * Returns the next sequential number from "01" to "20" (cycling back to "01" after "20").
 */
export function nextSequenceNumber(kind: MediaKind): string {
  let next = 1;
  if (typeof window !== "undefined") {
    try {
      const key = SEQ_STORAGE_KEYS[kind];
      const prev = parseInt(window.localStorage.getItem(key) || "0", 10);
      next = Number.isFinite(prev) && prev >= 1 ? (prev % 20) + 1 : 1;
      window.localStorage.setItem(key, String(next));
    } catch {
      next = Math.floor(Math.random() * 20) + 1;
    }
  }
  return String(next).padStart(2, "0");
}

export function resetSequenceNumber(kind: MediaKind): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(SEQ_STORAGE_KEYS[kind]);
    } catch {
      /* ignore */
    }
  }
}

/**
 * Generates a 3-character random alphanumeric code containing letters and/or numbers.
 */
export function randomCode3(): string {
  let out = "";
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const buf = new Uint32Array(3);
    crypto.getRandomValues(buf);
    for (let i = 0; i < 3; i++) {
      out += CODE_CHARS[buf[i] % CODE_CHARS.length];
    }
    return out;
  }
  for (let i = 0; i < 3; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function createLinkId(): string {
  const prefix = randomCode3().toUpperCase();
  const suffix = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${suffix}`;
}

/**
 * Generates a structured filename base (without extension), e.g.:
 *   arya-raw-02-H2c
 *   arya-merger-03-hst
 *   arya-clean-04-hs2
 *   arya-srtraw-01-h4r
 *   arya-srtclean-02-h2d
 *   arya-txt-01-H2c
 */
export function generateStructuredName(params: {
  stage: FileStage;
  persona?: { id?: string; name?: string } | null;
  sourceFilename?: string | null;
}): string {
  const charSlug = getCharacterSlug({
    sourceFilename: params.sourceFilename,
    persona: params.persona,
  });
  const kind = getMediaKindForStage(params.stage);
  const seq = nextSequenceNumber(kind);
  const code = randomCode3();
  return `${charSlug}-${params.stage}-${seq}-${code}`;
}
