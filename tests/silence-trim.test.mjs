import assert from "node:assert/strict";
import test from "node:test";
import { getSilenceTrim } from "../src/lib/silence-trim.ts";

test("Balanced triggers and retains pauses between Natural and Fast Cut", () => {
  const natural = getSilenceTrim("moderate");
  const balanced = getSilenceTrim("balanced");
  const fast = getSilenceTrim("fast");
  for (const setting of ["stop_duration", "stop_silence"]) {
    const seconds = (preset) => Number(preset.remove.match(new RegExp(setting + "=([0-9.]+)"))[1]);
    assert.ok(seconds(fast) < seconds(balanced));
    assert.ok(seconds(balanced) < seconds(natural));
  }
});

test("Off and unknown modes leave silence untouched", () => {
  assert.equal(getSilenceTrim("none"), null);
  assert.equal(getSilenceTrim("toString"), null);
});
