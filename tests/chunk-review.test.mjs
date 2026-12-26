import assert from "node:assert/strict";
import test from "node:test";
import { buildRetrySubrange, findMissingCaptions, nextRetryTemperature, replaceChunkCues, detectSubtitleTiming, compareChunkCaptions } from "../src/lib/chunk-review.ts";

const cue = (start, end, text = "Some transcribed words") => ({ id: 1, start, end, text });
const active = new Float32Array(40).fill(0.1);

test("flags active audio missing at the beginning, middle and end", () => {
  assert.deepEqual(findMissingCaptions(active, 10, [cue(2.5, 3.5), cue(6.5, 7.5)]).gaps,
    [{ start: 0, end: 2.5 }, { start: 3.5, end: 6.5 }, { start: 7.5, end: 10 }]);
});

test("allows subtitle gaps during pauses and entirely silent chunks", () => {
  const paused = new Float32Array(40);
  paused.fill(0.1, 0, 8);
  paused.fill(0.1, 32);
  assert.deepEqual(findMissingCaptions(paused, 10, [cue(0, 2), cue(8, 10)]).gaps, []);
  assert.deepEqual(findMissingCaptions(new Float32Array(40), 10, []), { gaps: [], sparse: false });
});

test("flags very short text stretched over active audio", () => {
  assert.equal(findMissingCaptions(active, 10, [cue(0, 10, "Hi")]).sparse, true);
});

test("replaces only the chosen chunk and keeps adjacent cues and offsets", () => {
  assert.deepEqual(
    replaceChunkCues([cue(0, 3, "Before"), cue(3, 5, "Old"), cue(6, 8, "After")],
      { offsetSec: 3, durationSec: 3 }, [cue(0.5, 2, "New")]),
    [cue(0, 3, "Before"), cue(3.5, 5, "New"), cue(6, 8, "After")],
  );
});

test("an SRT round trip keeps the chunk boundary and a short final cue", async () => {
  const { cuesToSrt, parseSrtCues } = await import("../src/lib/srt-chunker.ts");
  const chunk = { offsetSec: 3.001, durationSec: 2 };
  const original = replaceChunkCues([], chunk, [cue(0, 0.05, "Old")]);
  const saved = parseSrtCues(cuesToSrt(original, 0));
  assert.deepEqual(saved, original);
  assert.deepEqual(replaceChunkCues(saved, chunk, [cue(1.95, 2.5, "New")]),
    [cue(4.951, 5.001, "New")]);
});

test("detector reports long cues and uncovered intervals across the full timeline", () => {
  const issues = detectSubtitleTiming([cue(5, 10), cue(9, 13), cue(19, 20)], 26);
  assert.deepEqual(issues, [
    { kind: "gap", start: 0, end: 5 },
    { kind: "long", start: 5, end: 10 },
    { kind: "long", start: 9, end: 13 },
    { kind: "gap", start: 13, end: 19 },
    { kind: "gap", start: 20, end: 26 },
  ]);
});

test("retry feedback distinguishes the same response, revised timing and changed captions", () => {
  const original = [cue(30.001, 31, "Original")];
  assert.equal(compareChunkCaptions(original, [cue(30.001, 31, "Original")]), "same");
  assert.equal(compareChunkCaptions(original, [cue(30.001, 31.1, "Original")]), "timing");
  assert.equal(compareChunkCaptions(original, [cue(30.001, 31, "Revised")]), "text");
});

test("smart retry steps temperature and pads problem ranges within audio bounds", () => {
  assert.deepEqual([0, 1, 2, 3].map(nextRetryTemperature), [0.2, 0.4, 0.6, 0.2]);
  assert.deepEqual(buildRetrySubrange(0.4, 5, 10), { offsetSec: 0, durationSec: 6 });
  assert.deepEqual(buildRetrySubrange(110.2, 125.3, 126), { offsetSec: 109.2, durationSec: 16.8 });
});
