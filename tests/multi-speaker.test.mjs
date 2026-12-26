import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const src = readFileSync(
  new URL("../src/lib/multi-speaker.ts", import.meta.url),
  "utf8"
);
const { outputText } = ts.transpileModule(src, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const modUrl = `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`;
const { parseMultiSpeakerScript } = await import(modUrl);

test("splits normal text and {curly brace} text into Main and 2nd speaker", () => {
  const sample = `
Ab baari aayi border banane ki.
{Ye bada wala island mera.} <short pause> {Theek hai, line beech se kheench do!}
Bas us din se border ban gaya.
`;
  const res = parseMultiSpeakerScript(sample);
  assert.equal(res.unclosedBrace, false);
  assert.equal(res.hasSecondSpeaker, true);
  assert.equal(res.turns.length, 3);
  assert.equal(res.turns[0].speaker, "Narrator");
  assert.equal(res.turns[0].text, "Ab baari aayi border banane ki.");
  assert.equal(res.turns[1].speaker, "Character");
  assert.equal(
    res.turns[1].text,
    "Ye bada wala island mera. <short pause> Theek hai, line beech se kheench do!"
  );
  assert.equal(res.turns[2].speaker, "Narrator");
  assert.equal(res.turns[2].text, "Bas us din se border ban gaya.");
});

test("keeps <emotion> tags working inside both voices", () => {
  const sample = `Socho <short pause> agar aisa ho? {<laugh> Arre bhai, mast jugaad hai!} Sach mein.`;
  const res = parseMultiSpeakerScript(sample);
  assert.equal(res.mainTurnCount, 2);
  assert.equal(res.secondTurnCount, 1);
  assert.equal(res.turns[0].text, "Socho <short pause> agar aisa ho?");
  assert.equal(res.turns[1].text, "<laugh> Arre bhai, mast jugaad hai!");
});

test("handles plain script without braces as single Main speaker", () => {
  const res = parseMultiSpeakerScript("Sirf narrator ki line hai.");
  assert.equal(res.hasSecondSpeaker, false);
  assert.equal(res.mainTurnCount, 1);
  assert.equal(res.secondTurnCount, 0);
  assert.equal(res.unclosedBrace, false);
});

test("detects unclosed brace", () => {
  const res = parseMultiSpeakerScript("Hello {oops forgot closing brace");
  assert.equal(res.unclosedBrace, true);
});
