import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { VOICE_EFFECTS, getVoiceEffect, voiceEffectGraph } from "../src/lib/voice-effects.ts";

test("the catalog offers a broad set of distinct, selectable effects", () => {
  assert.ok(VOICE_EFFECTS.length >= 45);
  assert.equal(new Set(VOICE_EFFECTS.map(({ id }) => id)).size, VOICE_EFFECTS.length);
  assert.equal(new Set(VOICE_EFFECTS.map(({ filters }) => filters)).size, VOICE_EFFECTS.length);
  assert.equal(getVoiceEffect("toString"), undefined);
});

test("each effect renders in FFmpeg with both full and mixed intensity", {
  skip: spawnSync("ffmpeg", ["-version"]).status !== 0,
}, () => {
  for (const effect of VOICE_EFFECTS) {
    for (const intensity of [100, 50]) {
      const channels = "aformat=channel_layouts=" + (effect.stereo ? "stereo" : "mono");
      const graph = voiceEffectGraph(channels, effect, intensity);
      const result = spawnSync("ffmpeg", [
        "-v", "error", "-f", "lavfi", "-i", "sine=frequency=220:sample_rate=44100:duration=0.3",
        "-af", graph, "-f", "s16le", "-",
      ]);
      assert.equal(result.status, 0, effect.id + " " + intensity + ": " + result.stderr.toString());
      assert.ok(result.stdout.length > 0, effect.id + " returned empty audio");
    }
  }
});

test("zero intensity keeps the input graph", () => {
  assert.equal(voiceEffectGraph("anull", VOICE_EFFECTS[0], 0), "anull");
});
