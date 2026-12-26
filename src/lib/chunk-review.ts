import type { SrtCue } from "./srt-chunker";

export const WAVE_FRAME_SEC = 0.25;

export function findMissingCaptions(energy: Float32Array, duration: number, cues: SrtCue[]) {
  const levels = Array.from(energy).sort((a, b) => a - b);
  const noiseFloor = levels[Math.floor(levels.length * 0.15)] ?? 0;
  const typicalPeak = levels[Math.floor(levels.length * 0.9)] ?? 0;
  const threshold = Math.max(0.003, Math.min(noiseFloor * 2.5, typicalPeak * 0.45));
  const gaps: { start: number; end: number }[] = [];
  let activeSeconds = 0;
  let gapStart: number | null = null;
  let uncoveredSeconds = 0;
  let lastActiveEnd = 0;

  const finishGap = () => {
    if (gapStart !== null && uncoveredSeconds >= 2) {
      gaps.push({ start: gapStart, end: lastActiveEnd });
    }
    gapStart = null;
    uncoveredSeconds = 0;
  };

  const captions = cues.filter((cue) => cue.text.trim() && cue.end > cue.start);
  for (let i = 0; i < energy.length; i++) {
    const start = i * WAVE_FRAME_SEC;
    const end = Math.min(duration, start + WAVE_FRAME_SEC);
    if (end <= start) break;
    const captioned = captions.some((cue) => cue.start < end && cue.end > start);
    if (captioned || start - lastActiveEnd >= 0.5) finishGap();
    if (energy[i] < threshold) continue;
    activeSeconds += end - start;
    if (!captioned) {
      gapStart ??= start;
      lastActiveEnd = end;
      uncoveredSeconds += end - start;
    }
  }
  finishGap();

  const characterCount = captions.reduce(
    (count, cue) => count + (cue.text.match(/[\p{L}\p{N}]/gu)?.length ?? 0), 0
  );
  return { gaps, sparse: activeSeconds >= 5 && characterCount < activeSeconds };
}

export function replaceChunkCues(
  current: SrtCue[],
  chunk: { offsetSec: number; durationSec: number },
  localCues: SrtCue[],
): SrtCue[] {
  const { offsetSec, durationSec } = chunk;
  const roundTime = (time: number) => Math.round(time * 1000) / 1000;
  const start = roundTime(offsetSec);
  const end = roundTime(offsetSec + durationSec);
  const otherCues = current.filter((cue) => cue.start < start || cue.start >= end);
  const replacement = localCues
    .map((cue) => ({
      ...cue,
      start: roundTime(offsetSec + Math.max(0, cue.start)),
      end: Math.min(end, roundTime(offsetSec + cue.end)),
    }))
    .filter((cue) => cue.start < cue.end);
  return [...otherCues, ...replacement].sort((a, b) => a.start - b.start);
}

export interface SubtitleTimingIssue {
  kind: "gap" | "long";
  start: number;
  end: number;
}

export function detectSubtitleTiming(cues: SrtCue[], duration: number): SubtitleTimingIssue[] {
  const issues: SubtitleTimingIssue[] = [];
  let coveredUntil = 0;
  const intervals = cues
    .map((cue) => ({ start: Math.max(0, cue.start), end: Math.min(duration, cue.end) }))
    .filter(({ start, end }) => end > start)
    .sort((a, b) => a.start - b.start);

  for (const { start, end } of intervals) {
    if (start - coveredUntil >= 5) issues.push({ kind: "gap", start: coveredUntil, end: start });
    if (end - start >= 4) issues.push({ kind: "long", start, end });
    coveredUntil = Math.max(coveredUntil, end);
  }
  if (duration - coveredUntil >= 5) issues.push({ kind: "gap", start: coveredUntil, end: duration });
  return issues.sort((a, b) => a.start - b.start);
}

export function compareChunkCaptions(before: SrtCue[], after: SrtCue[]) {
  if (before.length !== after.length || before.some((cue, i) => cue.text.trim() !== after[i].text.trim())) {
    return "text";
  }
  return before.some((cue, i) =>
    Math.round(cue.start * 1000) !== Math.round(after[i].start * 1000) ||
    Math.round(cue.end * 1000) !== Math.round(after[i].end * 1000)
  ) ? "timing" : "same";
}

const SMART_RETRY_TEMPERATURES = [0.2, 0.4, 0.6] as const;

export function nextRetryTemperature(attempt: number): number {
  const idx = Math.max(0, Math.floor(attempt)) % SMART_RETRY_TEMPERATURES.length;
  return SMART_RETRY_TEMPERATURES[idx];
}

export function buildRetrySubrange(
  startSec: number,
  endSec: number,
  totalDuration: number,
  padSec = 1,
): { offsetSec: number; durationSec: number } {
  const safeTotal = Math.max(0, totalDuration);
  const start = Math.max(0, Math.min(safeTotal, startSec - padSec));
  const end = Math.max(start, Math.min(safeTotal, endSec + padSec));
  return {
    offsetSec: Math.round(start * 1000) / 1000,
    durationSec: Math.round((end - start) * 1000) / 1000,
  };
}
