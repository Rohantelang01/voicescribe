export const SILENCE_CUT_MODES = [
  { id: "moderate", label: "Natural", details: "Shortens longer pauses and keeps a relaxed delivery." },
  { id: "balanced", label: "Balanced", details: "Tightens pauses while leaving room to breathe." },
  { id: "fast", label: "Fast Cut", details: "Cuts shorter pauses for quicker pacing." },
] as const;

export type SilenceCutMode = (typeof SILENCE_CUT_MODES)[number]["id"];
export type SilenceTrim = SilenceCutMode | "none";

const FILTERS = {
  moderate: {
    gate: "agate=range=0.05:threshold=-42dB:ratio=2.5:attack=15:release=180",
    remove: "silenceremove=start_periods=1:start_duration=0.03:start_threshold=-42dB:stop_periods=-1:stop_duration=0.40:stop_threshold=-42dB:stop_silence=0.20",
  },
  balanced: {
    gate: "agate=range=0.035:threshold=-39dB:ratio=2.75:attack=12.5:release=150",
    remove: "silenceremove=start_periods=1:start_duration=0.025:start_threshold=-39dB:stop_periods=-1:stop_duration=0.29:stop_threshold=-39dB:stop_silence=0.14",
  },
  fast: {
    gate: "agate=range=0.02:threshold=-36dB:ratio=3:attack=10:release=120",
    remove: "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-36dB:stop_periods=-1:stop_duration=0.18:stop_threshold=-36dB:stop_silence=0.08",
  },
};

export function getSilenceTrim(value: unknown) {
  const mode = SILENCE_CUT_MODES.find(({ id }) => id === value);
  return mode ? { ...mode, ...FILTERS[mode.id] } : null;
}
