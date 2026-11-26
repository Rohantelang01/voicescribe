import { NextRequest, NextResponse } from "next/server";
import { GEMINI_VOICES, parsePersonaMap, PersonaConfig } from "@/lib/personas";
import {
  GROQ_MODEL_CHAIN,
  resolveGeminiTextModel,
  callGeminiGenerateText,
} from "@/lib/gemini-text-models";

export const maxDuration = 60;

const VOICE_LINES = GEMINI_VOICES.map((v) => `- ${v.name} (${v.gender}) — ${v.tone}`).join("\n");

const SYSTEM = `You design dynamic AI voiceover characters for VoiceScribe (Gemini 3.8 Flash TTS studio). The user describes the character in 1-2 lines — you decide everything else sensibly with authentic Indian character naming and genre styling.

OUTPUT: ONLY raw JSON (no fences, no explanation), EXACTLY this shape with one unique key:
{"persona_<name><timestamp>": {"id": same key, "name": ..., "title": ..., "domain": ..., "gender": "Female"|"Male", "perceivedAge": "25" (string), "avatarEmoji": "...", "baseVoice": ONE name from VOICE LIST (exact spelling), "pacingNote": "... (~145 WPM)", "directorPrompt": "1-3 concise descriptive sentences for Gemini 3.8 speechMetadata.style (acting emotion, vocal timbre/pitch, accent vibe, pace ~WPM, pause style).", "templates": [{"id": "template_...", "title": ..., "topic": ..., "text": "2-4 lines verbatim sample script (only spoken words + optional <short pause>, <breath>, <laugh>, <sigh> angle-bracket tags)"}], "isBuiltIn": false}}

RULES:
1. baseVoice MUST be exactly one name from VOICE LIST. gender must match it.
2. Character names should be authentic Indian names (e.g. Arya, Leo, Gyan, Kabir, Ananya, Rahul, Meera, Vikram, Dev, Priya).
3. GEMINI 3.8 STYLE: Keep directorPrompt concise and descriptive (it feeds directly into speechMetadata.style — do NOT include "Speaker:", "Consistency Lock:", or multi-paragraph boilerplate).
4. VERBATIM TEXT: templates[].text is spoken verbatim by Gemini 3.8. NEVER include square-bracket tags [...] or parenthetical stage directions (...) inside text; use only angle-bracket tags like <short pause> if needed.
5. perceivedAge is a string. No avatarUrl. No extra fields. Valid JSON only.

VOICE LIST:
${VOICE_LINES}`;

async function callGroq(apiKey: string, model: string, user: string): Promise<string> {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      temperature: 0.5,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e?.error?.message || `Groq ${model} failed (${res.status})`);
  }
  const d = await res.json();
  return (d.choices?.[0]?.message?.content || "").trim();
}

async function callGemini(apiKey: string, model: string, user: string): Promise<{ text: string; model: string }> {
  const res = await callGeminiGenerateText({
    apiKey,
    model,
    systemPrompt: SYSTEM,
    messages: [{ role: "user", content: user }],
    temperature: 0.5,
  });
  return {
    text: res.text.replace(/^```[a-z]*\n?/i, "").replace(/```$/i, "").trim(),
    model: res.model,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const description: string = (body.description || "").trim();
    const groqApiKey: string = (body.groqApiKey || "").trim();
    const geminiApiKey: string = (body.geminiApiKey || "").trim();
    let provider: string = body.provider === "gemini" ? "gemini" : "groq";
    if (provider === "groq" && !groqApiKey && geminiApiKey) provider = "gemini";
    if (provider === "gemini" && !geminiApiKey && groqApiKey) provider = "groq";

    if (!description) {
      return NextResponse.json({ error: "Please provide a 1–2 line description of the character" }, { status: 400 });
    }
    if (provider === "groq" && !groqApiKey) {
      return NextResponse.json({ error: "Groq API Key is required. Please set it in API Settings." }, { status: 400 });
    }
    if (provider === "gemini" && !geminiApiKey) {
      return NextResponse.json({ error: "Gemini API Key is required. Please set it in API Settings." }, { status: 400 });
    }

    const user = `Character description: ${description}\nUnique id ke liye timestamp: ${Date.now()}`;
    let out = "";
    let usedModel = "";
    if (provider === "groq") {
      const chain = [body.model, ...GROQ_MODEL_CHAIN].filter(Boolean).filter((m, i, a) => a.indexOf(m) === i);
      let lastErr = "";
      for (const m of chain.length ? chain : GROQ_MODEL_CHAIN) {
        try {
          out = await callGroq(groqApiKey, m, user);
          if (out) {
            usedModel = m;
            break;
          }
        } catch (e) {
          lastErr = e instanceof Error ? e.message : String(e);
        }
      }
      if (!out) {
        return NextResponse.json({ error: `AI generate fail: ${lastErr}` }, { status: 502 });
      }
    } else {
      const model = resolveGeminiTextModel(body.model || "gemini-3.1-flash-lite");
      try {
        const res = await callGemini(geminiApiKey, model, user);
        out = res.text;
        usedModel = res.model;
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : "Gemini generate fail" },
          { status: 502 }
        );
      }
    }

    const map = parsePersonaMap(out);
    if (!map) {
      return NextResponse.json(
        { error: "AI failed to return a valid persona JSON. Please adjust your description and retry." },
        { status: 502 }
      );
    }
    const firstId = Object.keys(map)[0];
    const persona: PersonaConfig = map[firstId];
    return NextResponse.json({ success: true, provider, model: usedModel, personaId: firstId, persona });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Generate fail" },
      { status: 500 }
    );
  }
}
