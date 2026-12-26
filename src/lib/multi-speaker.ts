// ─────────────────────────────────────────────────────────────
// multi-speaker.ts
// Ultra-simple 2-speaker `{...}` parser for Gemini 3.8 single-call TTS.
//   - Normal text outside `{}` -> "Narrator" (Main persona voice)
//   - Text inside `{...}`       -> "Character" (2nd voice, e.g. Puck)
//   - Inline `<...>` emotion/pause tags work inside BOTH!
// ─────────────────────────────────────────────────────────────

export type SpeakerRole = "Narrator" | "Character";

export interface SpeakerTurn {
  speaker: SpeakerRole;
  text: string;
  style?: string;
}

export interface ParsedDualSpeakerScript {
  turns: SpeakerTurn[];
  mainTurnCount: number;
  secondTurnCount: number;
  hasSecondSpeaker: boolean;
  unclosedBrace: boolean;
}

// Pure inline vocal tag only, e.g. "<short pause>" or "<sigh> <breath>"
const ONLY_VOCAL_TAGS_RE = /^(?:<[^<>]{1,40}>\s*)+$/;

/**
 * Splits a script into merged Narrator (outside `{}`) and Character (inside `{}`) turns.
 */
export function parseMultiSpeakerScript(rawScript: string): ParsedDualSpeakerScript {
  const input = (rawScript || "").replace(/\r\n/g, "\n");
  if (!input.trim()) {
    return {
      turns: [],
      mainTurnCount: 0,
      secondTurnCount: 0,
      hasSecondSpeaker: false,
      unclosedBrace: false,
    };
  }

  const openCount = (input.match(/\{/g) || []).length;
  const closeCount = (input.match(/\}/g) || []).length;
  const unclosedBrace = openCount !== closeCount;

  const rawTurns: SpeakerTurn[] = [];
  const braceRe = /\{([^{}]*)\}/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = braceRe.exec(input)) !== null) {
    const before = input.slice(lastIndex, match.index).replace(/\s+/g, " ").trim();
    if (before) {
      rawTurns.push({ speaker: "Narrator", text: before });
    }
    const inside = match[1].replace(/\s+/g, " ").trim();
    if (inside) {
      rawTurns.push({ speaker: "Character", text: inside });
    }
    lastIndex = match.index + match[0].length;
  }

  const tail = input.slice(lastIndex).replace(/\s+/g, " ").trim();
  if (tail) {
    rawTurns.push({ speaker: "Narrator", text: tail });
  }

  // If a pure vocal tag (like `<short pause>`) sits directly between two `{...}` blocks,
  // attach it to the previous Character turn instead of creating a tiny Narrator turn.
  const smoothed: SpeakerTurn[] = [];
  for (let i = 0; i < rawTurns.length; i++) {
    const cur = rawTurns[i];
    const prev = smoothed[smoothed.length - 1];
    const next = rawTurns[i + 1];

    if (
      cur.speaker === "Narrator" &&
      ONLY_VOCAL_TAGS_RE.test(cur.text) &&
      prev?.speaker === "Character" &&
      next?.speaker === "Character"
    ) {
      prev.text = `${prev.text} ${cur.text}`.trim();
      continue;
    }

    if (prev && prev.speaker === cur.speaker) {
      prev.text = `${prev.text} ${cur.text}`.trim();
    } else {
      smoothed.push({ speaker: cur.speaker, text: cur.text });
    }
  }

  const mainTurnCount = smoothed.filter((t) => t.speaker === "Narrator").length;
  const secondTurnCount = smoothed.filter((t) => t.speaker === "Character").length;

  return {
    turns: smoothed,
    mainTurnCount,
    secondTurnCount,
    hasSecondSpeaker: secondTurnCount > 0,
    unclosedBrace,
  };
}
