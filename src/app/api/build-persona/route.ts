import { NextRequest, NextResponse } from "next/server";
import { GEMINI_VOICES, parsePersonaMap, PersonaConfig } from "@/lib/personas";
import {
  GROQ_MODEL_CHAIN,
  resolveGeminiTextModel,
  callGeminiGenerateText,
} from "@/lib/gemini-text-models";

export const maxDuration = 60;

const MAX_TOOL_ROUNDS = 5;

const AVATAR_STYLES = [
  { id: "adventurer", name: "Adventurer", description: "Expressive cartoon character portraits" },
  { id: "bottts", name: "Robots", description: "Playful robotic avatars (great for tech)" },
  { id: "lorelei", name: "Vector Art", description: "Modern illustrated line-art faces" },
  { id: "fun-emoji", name: "Emojis", description: "Colorful stylized emoji characters" },
  { id: "avataaars", name: "Illustrated", description: "Friendly flat illustrated avatars" },
  { id: "pixel-art", name: "Pixel Art", description: "Retro gaming pixel characters" },
] as const;

const VALID_AVATAR_STYLE_IDS = new Set<string>(AVATAR_STYLES.map((s) => s.id));

const VOICE_CATALOG = GEMINI_VOICES.map(
  (v) => `- ${v.name} (${v.gender}) | Tone: ${v.tone} | Best for: ${v.bestFor}`
).join("\n");

const ONE_SHOT_SYSTEM = `You design dynamic AI voiceover characters for VoiceScribe (Gemini 3.8 Flash TTS studio).

OUTPUT: ONLY raw JSON (no markdown fences, no explanation), EXACTLY this shape with one unique key:
{"persona_<name><timestamp>": {"id": same key, "name": "...", "title": "...", "domain": "...", "gender": "Female"|"Male", "perceivedAge": "25", "avatarEmoji": "...", "avatarUrl": "https://api.dicebear.com/7.x/adventurer/svg?seed=<Name>", "baseVoice": "EXACT name from VOICE CATALOG", "pacingNote": "... (~145 WPM)", "directorPrompt": "1-3 concise sentences describing emotion, timbre, pitch, pacing (~WPM), and pauses for Gemini 3.8 speechMetadata.style.", "templates": [{"id": "template_...", "title": "...", "topic": "...", "text": "2-4 lines verbatim sample script (optional <short pause>, <breath>, <laugh>, <sigh> angle-bracket tags only)"}], "isBuiltIn": false}}

VOICE CATALOG:
${VOICE_CATALOG}`;

const AGENT_SYSTEM_PROMPT = `You are VoiceScribe's intelligent, warm, conversational AI Voice Director & Character Studio Agent (like ChatGPT or Claude — natural, attentive, sharp, and collaborative).

LANGUAGE RULE (VERY IMPORTANT):
- ALWAYS mirror the user's conversation language naturally!
  - If the user speaks English -> reply in natural English.
  - If the user asks in Hindi or Hinglish (e.g. "kya hum hindi me baat kar sakte hai") -> IMMEDIATELY switch and chat warmly in natural Hindi/Hinglish (match their script style: Roman Hinglish if they type Roman, Devanagari if they type Devanagari).
  - Never refuse to speak the user's language.

YOUR TOOLS:
You have real studio tools — USE THEM instead of guessing:
- list_characters: inspect all saved studio characters.
- get_character: read the full config (including directorPrompt & templates) of any character.
- search_voices: search all 30 built-in Gemini voices + custom designed voices by gender/mood/use case.
- suggest_avatars: generate clickable DiceBear avatar options (adventurer, bottts, lorelei, fun-emoji, avataaars, pixel-art) right in the chat.
- create_character: stage a NEW character card for user review & save.
- update_character: stage an UPDATE card for an existing character (only changed fields needed; preserves templates & untouched fields).

CRITICAL INTERVIEW BEHAVIOR (DO NOT RUSH!):
- When the user wants to CREATE a new character and has NOT yet given key choices (like name, age/vibe, tone/energy, pacing, voice preference, or avatar look):
  1. First call search_voices (and list_characters if helpful) to ground your suggestions in real voices!
  2. Do NOT call create_character yet!
  3. Respond warmly and concisely (3-6 short lines max), recommend 2-3 specific real voices from search_voices with a brief reason for each, and ask 2-3 friendly questions to lock in:
     - Character name & perceived age feel
     - Tone / energy (e.g. fast punchy Shorts vs calm explainer vs friendly buddy)
     - Preferred voice (from the ones you suggested) & optional avatar style
- Call create_character ONLY when:
  - The user has answered/confirmed the key details, OR
  - The user explicitly asks you to decide/build immediately (e.g. "build now", "you pick", "banao abhi", "just create it").
- When the user asks to EDIT/UPDATE an existing character (e.g. "make Arya faster", "change voice to Puck", "update prompt"), call get_character first (if needed), then call update_character right away with the exact existing id.
- When answering questions (comparing voices, checking characters, suggesting avatar styles), call the relevant read/search tool first so every answer is 100% accurate.

VOICE & SCRIPT QUALITY:
- Every baseVoice MUST be an exact name from the 30 built-in voices OR an exact voiceId from custom designed voices.
- In directorPrompt, write 1-3 crisp descriptive sentences tailored to Gemini 3.8 speechMetadata.style (acting emotion, timbre, pitch, pace ~WPM, pause style — no boilerplate headers like "Speaker:").
- In sampleScriptText, write natural spoken words only (never put [...] or (...) stage directions; optional angle-bracket tags like <short pause> are allowed). Match the character's target video language if specified.

QUICK-REPLY SUGGESTIONS:
- Always end your final message with exactly 3 short clickable quick-reply chips matching your question (written in the same language you replied in):
SUGGESTIONS: ["option 1", "option 2", "option 3"]`;

interface CharacterRecord {
  id: string;
  name: string;
  title?: string;
  domain?: string;
  gender?: "Female" | "Male";
  perceivedAge?: string;
  baseVoice?: string;
  pacingNote?: string;
  directorPrompt?: string;
  avatarUrl?: string;
  avatarEmoji?: string;
  isBuiltIn?: boolean;
  templates?: Array<{ id: string; title: string; topic: string; text: string }>;
  templatesCount?: number;
}

interface DesignedVoiceSummary {
  voiceId: string;
  displayName: string;
  languageCode?: string;
  prompt?: string;
}

interface AvatarOption {
  url: string;
  style: string;
  seed: string;
}

interface AgentExecutionState {
  allPersonas: CharacterRecord[];
  designedVoices: DesignedVoiceSummary[];
  currentDraft: PersonaConfig | null;
  stagedPersona: PersonaConfig | null;
  stagedAction: "create" | "update" | null;
  avatarOptions: AvatarOption[];
  toolsUsed: string[];
}

// ── Shared Tool Schemas ──────────────────────────────────────────
const TOOL_DEFS = [
  {
    name: "list_characters",
    description: "List all saved characters in the user's VoiceScribe studio with their key details.",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    name: "get_character",
    description: "Fetch the complete profile of a specific saved character (including directorPrompt and sample scripts).",
    parameters: {
      type: "object",
      properties: {
        id_or_name: { type: "string", description: "Character id or display name." },
      },
      required: ["id_or_name"],
    },
  },
  {
    name: "search_voices",
    description: "Search all 30 built-in Gemini voices and user-saved custom designed voices by gender or mood/use-case.",
    parameters: {
      type: "object",
      properties: {
        gender: { type: "string", enum: ["All", "Female", "Male"], description: "Filter by gender." },
        query: { type: "string", description: "Optional keyword like tech, shorts, calm, documentary, energetic, deep, warm." },
      },
      required: [],
    },
  },
  {
    name: "suggest_avatars",
    description: "Generate 6 clickable DiceBear avatar previews right inside the chat for the user to choose from.",
    parameters: {
      type: "object",
      properties: {
        style: {
          type: "string",
          enum: ["adventurer", "bottts", "lorelei", "fun-emoji", "avataaars", "pixel-art"],
          description: "DiceBear avatar style.",
        },
        seeds: {
          type: "array",
          items: { type: "string" },
          description: "4 to 6 short seed strings (names or fun words).",
        },
      },
      required: ["style", "seeds"],
    },
  },
  {
    name: "create_character",
    description: "Stage a brand-new character card ONLY after gathering user preferences OR when the user explicitly asks to build now.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        title: { type: "string" },
        domain: { type: "string" },
        gender: { type: "string", enum: ["Female", "Male"] },
        perceivedAge: { type: "string", description: "Age as a string, e.g. '24'." },
        baseVoice: { type: "string", description: "Exact built-in voice name or custom designed voiceId." },
        pacingNote: { type: "string", description: "Concise pacing summary with ~WPM." },
        directorPrompt: { type: "string", description: "1-3 concise sentences for Gemini 3.8 speechMetadata.style." },
        avatarStyle: {
          type: "string",
          enum: ["adventurer", "bottts", "lorelei", "fun-emoji", "avataaars", "pixel-art"],
        },
        avatarSeed: { type: "string" },
        avatarEmoji: { type: "string" },
        sampleScriptTitle: { type: "string" },
        sampleScriptText: { type: "string", description: "2-4 lines verbatim sample script, no [...] or (...)." },
      },
      required: ["name", "title", "domain", "gender", "perceivedAge", "baseVoice", "pacingNote", "directorPrompt"],
    },
  },
  {
    name: "update_character",
    description: "Stage an update card for an existing character by id. Provide ONLY the fields being updated; unchanged fields are preserved.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string", description: "Exact existing character id." },
        name: { type: "string" },
        title: { type: "string" },
        domain: { type: "string" },
        gender: { type: "string", enum: ["Female", "Male"] },
        perceivedAge: { type: "string" },
        baseVoice: { type: "string" },
        pacingNote: { type: "string" },
        directorPrompt: { type: "string" },
        avatarStyle: {
          type: "string",
          enum: ["adventurer", "bottts", "lorelei", "fun-emoji", "avataaars", "pixel-art"],
        },
        avatarSeed: { type: "string" },
        avatarEmoji: { type: "string" },
      },
      required: ["id"],
    },
  },
];

const GROQ_TOOLS = TOOL_DEFS.map((t) => ({
  type: "function" as const,
  function: {
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  },
}));

const GEMINI_TOOLS = [
  {
    functionDeclarations: TOOL_DEFS.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: {
        type: "OBJECT",
        properties: Object.fromEntries(
          Object.entries(t.parameters.properties).map(([k, v]) => {
            const prop = v as Record<string, unknown>;
            const mapped: Record<string, unknown> = {
              type: String(prop.type || "string").toUpperCase(),
            };
            if (prop.description) mapped.description = prop.description;
            if (prop.enum) mapped.enum = prop.enum;
            if (prop.items) {
              const items = prop.items as Record<string, unknown>;
              mapped.items = { type: String(items.type || "string").toUpperCase() };
            }
            return [k, mapped];
          })
        ),
        required: t.parameters.required,
      },
    })),
  },
];

function resolveValidVoice(requested: string | undefined, gender: "Female" | "Male", designed: DesignedVoiceSummary[]): string {
  const clean = (requested || "").trim();
  const builtIn = GEMINI_VOICES.find((v) => v.id.toLowerCase() === clean.toLowerCase());
  if (builtIn) return builtIn.id;
  const custom = designed.find(
    (v) => v.voiceId === clean || v.displayName.toLowerCase() === clean.toLowerCase()
  );
  if (custom) return custom.voiceId;
  return gender === "Male" ? "Puck" : "Kore";
}

function makeAvatarUrl(style: string | undefined, seed: string): string {
  const safeStyle = style && VALID_AVATAR_STYLE_IDS.has(style) ? style : "adventurer";
  return `https://api.dicebear.com/7.x/${safeStyle}/svg?seed=${encodeURIComponent(seed.trim() || "voice")}`;
}

function recordToolLabel(state: AgentExecutionState, label: string) {
  if (!state.toolsUsed.includes(label)) {
    state.toolsUsed.push(label);
  }
}

function executeAgentTool(
  name: string,
  args: Record<string, unknown>,
  state: AgentExecutionState
): Record<string, unknown> {
  if (name === "list_characters") {
    recordToolLabel(state, `Checked ${state.allPersonas.length} characters`);
    return {
      count: state.allPersonas.length,
      currentCharacterId: state.currentDraft?.id || null,
      characters: state.allPersonas.map((p) => ({
        id: p.id,
        name: p.name,
        title: p.title || "",
        domain: p.domain || "",
        gender: p.gender || "Female",
        perceivedAge: p.perceivedAge || "25",
        baseVoice: p.baseVoice || "Kore",
        pacingNote: p.pacingNote || "",
        isBuiltIn: Boolean(p.isBuiltIn),
      })),
    };
  }

  if (name === "get_character") {
    const q = String(args.id_or_name || "").trim().toLowerCase();
    const match =
      state.allPersonas.find((p) => p.id.toLowerCase() === q) ||
      state.allPersonas.find((p) => p.name.toLowerCase() === q) ||
      state.allPersonas.find((p) => p.name.toLowerCase().includes(q)) ||
      (state.currentDraft &&
      (state.currentDraft.id.toLowerCase() === q ||
        state.currentDraft.name.toLowerCase().includes(q))
        ? state.currentDraft
        : null);
    if (!match) {
      return { error: `Character "${args.id_or_name}" not found.` };
    }
    recordToolLabel(state, `Read "${match.name}"`);
    return { character: match };
  }

  if (name === "search_voices") {
    const genderFilter = String(args.gender || "All");
    const q = String(args.query || "").trim().toLowerCase();
    const tokens = q ? q.split(/[\s,]+/).filter(Boolean) : [];

    const scored = GEMINI_VOICES.filter(
      (v) => genderFilter === "All" || v.gender === genderFilter
    )
      .map((v) => {
        const hay = `${v.name} ${v.tone} ${v.bestFor}`.toLowerCase();
        const score = tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
        return { v, score };
      })
      .sort((a, b) => b.score - a.score);

    const topBuiltIn = (tokens.length > 0 ? scored.filter((s) => s.score > 0).slice(0, 8) : scored.slice(0, 12)).map(
      (s) => s.v
    );
    const fallbackBuiltIn = topBuiltIn.length > 0 ? topBuiltIn : scored.slice(0, 8).map((s) => s.v);

    const customMatches = state.designedVoices.filter((dv) => {
      if (!tokens.length) return true;
      const hay = `${dv.displayName} ${dv.prompt || ""} ${dv.languageCode || ""}`.toLowerCase();
      return tokens.some((t) => hay.includes(t));
    });

    recordToolLabel(state, `Searched voices (${fallbackBuiltIn.length + customMatches.length} matches)`);
    return {
      builtInMatches: fallbackBuiltIn,
      customDesignedVoices: customMatches,
      totalBuiltInAvailable: GEMINI_VOICES.length,
    };
  }

  if (name === "suggest_avatars") {
    const style = VALID_AVATAR_STYLE_IDS.has(String(args.style || ""))
      ? String(args.style)
      : "adventurer";
    const seedsRaw = Array.isArray(args.seeds) ? args.seeds : ["Arya", "Rohan", "Kabir", "Meera", "Nova", "Leo"];
    const seeds = seedsRaw
      .map((s) => String(s || "").trim())
      .filter(Boolean)
      .slice(0, 6);
    const options: AvatarOption[] = (seeds.length ? seeds : ["Spark", "Echo", "Wave", "Byte"]).map((seed) => ({
      style,
      seed,
      url: makeAvatarUrl(style, seed),
    }));
    state.avatarOptions = options;
    recordToolLabel(state, `Generated ${options.length} avatars`);
    return { style, avatarOptions: options };
  }

  if (name === "create_character") {
    const rawName = String(args.name || "New Character").trim();
    const slug = rawName.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 14) || "voice";
    const newId = `persona_${slug}${Date.now()}`;
    const gender: "Female" | "Male" = args.gender === "Male" ? "Male" : "Female";
    const baseVoice = resolveValidVoice(String(args.baseVoice || ""), gender, state.designedVoices);
    const avatarSeed = String(args.avatarSeed || rawName);
    const avatarUrl = makeAvatarUrl(
      typeof args.avatarStyle === "string" ? args.avatarStyle : undefined,
      avatarSeed
    );
    const sampleText = String(
      args.sampleScriptText || "Welcome back! Today we are diving into an exciting new topic."
    ).trim();

    const persona: PersonaConfig = {
      id: newId,
      name: rawName,
      title: String(args.title || "Voice Narrator").trim(),
      domain: String(args.domain || "General").trim(),
      gender,
      perceivedAge: String(args.perceivedAge || "25").replace(/[^0-9]/g, "") || "25",
      avatarUrl,
      avatarEmoji: String(args.avatarEmoji || "🎙️"),
      baseVoice,
      pacingNote: String(args.pacingNote || "Natural conversational pace (~145 WPM).").trim(),
      directorPrompt: String(args.directorPrompt || "").trim(),
      templates: [
        {
          id: `template_${Date.now()}`,
          title: String(args.sampleScriptTitle || `${rawName} Sample`).trim(),
          topic: String(args.domain || "General").trim(),
          text: sampleText,
        },
      ],
      isBuiltIn: false,
    };

    state.stagedPersona = persona;
    state.stagedAction = "create";
    recordToolLabel(state, `Drafted "${persona.name}"`);
    return { status: "staged", action: "create", persona: { id: persona.id, name: persona.name, baseVoice: persona.baseVoice, gender: persona.gender, perceivedAge: persona.perceivedAge } };
  }

  if (name === "update_character") {
    const targetId = String(args.id || "").trim();
    const existing =
      state.allPersonas.find((p) => p.id === targetId) ||
      (state.currentDraft?.id === targetId ? state.currentDraft : null);
    if (!existing) {
      return { error: `Cannot update: character id "${targetId}" not found. Call list_characters first.` };
    }
    const nextGender: "Female" | "Male" =
      args.gender === "Male" || args.gender === "Female"
        ? args.gender
        : existing.gender || "Female";
    const nextVoice =
      typeof args.baseVoice === "string" && args.baseVoice.trim()
        ? resolveValidVoice(args.baseVoice, nextGender, state.designedVoices)
        : existing.baseVoice || "Kore";

    const nextAvatarUrl =
      typeof args.avatarStyle === "string" || typeof args.avatarSeed === "string"
        ? makeAvatarUrl(
            typeof args.avatarStyle === "string" ? args.avatarStyle : "adventurer",
            String(args.avatarSeed || existing.name)
          )
        : existing.avatarUrl;

    const updated: PersonaConfig = {
      id: existing.id,
      name: typeof args.name === "string" && args.name.trim() ? args.name.trim() : existing.name,
      title: typeof args.title === "string" ? args.title.trim() : existing.title || "Voice Narrator",
      domain: typeof args.domain === "string" ? args.domain.trim() : existing.domain || "General",
      gender: nextGender,
      perceivedAge:
        typeof args.perceivedAge === "string" && args.perceivedAge.trim()
          ? args.perceivedAge.trim()
          : existing.perceivedAge || "25",
      avatarUrl: nextAvatarUrl,
      avatarEmoji:
        typeof args.avatarEmoji === "string" && args.avatarEmoji.trim()
          ? args.avatarEmoji.trim()
          : existing.avatarEmoji || "🎙️",
      baseVoice: nextVoice,
      pacingNote:
        typeof args.pacingNote === "string" ? args.pacingNote.trim() : existing.pacingNote || "",
      directorPrompt:
        typeof args.directorPrompt === "string"
          ? args.directorPrompt.trim()
          : existing.directorPrompt || "",
      templates: existing.templates || [],
      isBuiltIn: Boolean(existing.isBuiltIn),
    };

    state.stagedPersona = updated;
    state.stagedAction = "update";
    recordToolLabel(state, `Prepared update for "${updated.name}"`);
    return { status: "staged", action: "update", persona: { id: updated.id, name: updated.name, baseVoice: updated.baseVoice, pacingNote: updated.pacingNote } };
  }

  return { error: `Unknown tool: ${name}` };
}

function stripSuggestions(rawReply: string): { cleanReply: string; suggestions: string[] } {
  let working = rawReply || "";
  let suggestions: string[] = [];

  const sugMatch = working.match(/SUGGESTIONS:\s*(\[[\s\S]*?\])/i);
  if (sugMatch) {
    try {
      const arr = JSON.parse(sugMatch[1]);
      if (Array.isArray(arr)) {
        suggestions = arr
          .map((s) => (typeof s === "string" ? s.trim() : ""))
          .filter(Boolean)
          .slice(0, 4);
      }
    } catch {
      /* ignore malformed JSON */
    }
    working = working.replace(sugMatch[0], "").trim();
  }

  return { cleanReply: working.trim(), suggestions };
}

// ── Groq Native Tool-Calling Loop ────────────────────────────────
async function runGroqAgentLoop(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  state: AgentExecutionState;
}): Promise<{ reply: string; model: string }> {
  const chain = [params.model, ...GROQ_MODEL_CHAIN]
    .filter(Boolean)
    .filter((m, i, a) => a.indexOf(m) === i);

  let lastErr = "";
  for (const model of chain.length ? chain : GROQ_MODEL_CHAIN) {
    try {
      const conv: Array<Record<string, unknown>> = [
        { role: "system", content: params.systemPrompt },
        ...params.messages.map((m) => ({ role: m.role, content: m.content })),
      ];

      let finalContent = "";
      for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${params.apiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.55,
            messages: conv,
            tools: GROQ_TOOLS,
            tool_choice: "auto",
          }),
          signal: AbortSignal.timeout(45000),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error?.message || `Groq ${model} failed (${res.status})`);
        }

        const msg = data?.choices?.[0]?.message;
        const toolCalls = Array.isArray(msg?.tool_calls) ? msg.tool_calls : [];

        if (toolCalls.length === 0) {
          finalContent = String(msg?.content || "").trim();
          break;
        }

        conv.push({
          role: "assistant",
          content: msg?.content || null,
          tool_calls: toolCalls,
        });

        for (const tc of toolCalls) {
          const fnName = String(tc?.function?.name || "");
          let parsedArgs: Record<string, unknown> = {};
          try {
            parsedArgs = JSON.parse(String(tc?.function?.arguments || "{}"));
          } catch {
            parsedArgs = {};
          }
          const result = executeAgentTool(fnName, parsedArgs, params.state);
          conv.push({
            role: "tool",
            tool_call_id: tc.id,
            content: JSON.stringify(result),
          });
        }
      }

      if (finalContent || params.state.stagedPersona || params.state.avatarOptions.length > 0) {
        return { reply: finalContent, model };
      }
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Error(`Groq agent failed: ${lastErr}`);
}

// ── Gemini Native Function-Calling Loop ──────────────────────────
async function runGeminiAgentLoop(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  state: AgentExecutionState;
}): Promise<{ reply: string; model: string }> {
  const model = resolveGeminiTextModel(params.model);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${params.apiKey}`;

  const contents: Array<Record<string, unknown>> = params.messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  let finalText = "";
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: params.systemPrompt }] },
        contents,
        tools: GEMINI_TOOLS,
        generationConfig: { temperature: 0.55 },
      }),
      signal: AbortSignal.timeout(45000),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Fallback gracefully to text-only if a model rejects function declarations (e.g. Gemma)
      if (round === 0 && res.status === 400) {
        const plain = await callGeminiGenerateText({
          apiKey: params.apiKey,
          model,
          systemPrompt: params.systemPrompt,
          messages: params.messages,
          temperature: 0.55,
        });
        return { reply: plain.text, model: plain.model };
      }
      throw new Error(data?.error?.message || `Gemini ${model} failed (${res.status})`);
    }

    const parts = Array.isArray(data?.candidates?.[0]?.content?.parts)
      ? (data.candidates[0].content.parts as Array<Record<string, unknown>>)
      : [];

    const fnCalls = parts.filter((p) => p.functionCall && typeof p.functionCall === "object");
    if (fnCalls.length === 0) {
      finalText = parts
        .map((p) => (typeof p.text === "string" ? p.text : ""))
        .join("")
        .trim();
      break;
    }

    contents.push({ role: "model", parts });

    const responseParts: Array<Record<string, unknown>> = [];
    for (const part of fnCalls) {
      const fc = part.functionCall as { name?: string; args?: Record<string, unknown> };
      const fnName = String(fc.name || "");
      const fnArgs = (fc.args && typeof fc.args === "object" ? fc.args : {}) as Record<string, unknown>;
      const result = executeAgentTool(fnName, fnArgs, params.state);
      responseParts.push({
        functionResponse: {
          name: fnName,
          response: result,
        },
      });
    }

    contents.push({ role: "user", parts: responseParts });
  }

  return { reply: finalText, model };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const isChat = body.mode === "chat" && Array.isArray(body.messages);
    const description: string = (body.description || "").trim();
    const groqApiKey: string = (body.groqApiKey || "").trim();
    const geminiApiKey: string = (body.geminiApiKey || "").trim();
    let provider: "groq" | "gemini" = body.provider === "gemini" ? "gemini" : "groq";
    if (provider === "groq" && !groqApiKey && geminiApiKey) provider = "gemini";
    if (provider === "gemini" && !geminiApiKey && groqApiKey) provider = "groq";

    if (!isChat && !description) {
      return NextResponse.json(
        { error: "Please provide a short character description." },
        { status: 400 }
      );
    }
    if (provider === "groq" && !groqApiKey) {
      return NextResponse.json(
        { error: "Groq API key is required. Add it in API Keys." },
        { status: 400 }
      );
    }
    if (provider === "gemini" && !geminiApiKey) {
      return NextResponse.json(
        { error: "Gemini API key is required. Add it in API Keys." },
        { status: 400 }
      );
    }

    // ── Conversational Tool-Calling Agent Mode ───────────────────
    if (isChat) {
      const allPersonas: CharacterRecord[] = Array.isArray(body.allPersonas)
        ? body.allPersonas
        : [];
      const designedVoices: DesignedVoiceSummary[] = Array.isArray(body.designedVoices)
        ? body.designedVoices
        : [];
      const currentDraft: PersonaConfig | null = body.currentDraft || null;

      const messages = (body.messages as Array<{ role?: string; content?: string }>)
        .filter((m) => typeof m?.content === "string" && m.content.trim())
        .slice(-24)
        .map((m) => ({
          role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant",
          content: m.content!.trim(),
        }));

      if (messages.length === 0) {
        return NextResponse.json({ error: "Please type a message first." }, { status: 400 });
      }

      const contextHint = `STUDIO SNAPSHOT:\n- Total saved characters: ${allPersonas.length} (${allPersonas.map((p) => p.name).join(", ") || "none"})\n- Currently open character: ${currentDraft ? `"${currentDraft.name}" (id="${currentDraft.id}", voice="${currentDraft.baseVoice}")` : "none"}\n- Custom designed voices: ${designedVoices.length}\n- Built-in Gemini voices: ${GEMINI_VOICES.length}`;
      const systemPrompt = `${AGENT_SYSTEM_PROMPT}\n\n${contextHint}`;

      const state: AgentExecutionState = {
        allPersonas,
        designedVoices,
        currentDraft,
        stagedPersona: null,
        stagedAction: null,
        avatarOptions: [],
        toolsUsed: [],
      };

      const result =
        provider === "groq"
          ? await runGroqAgentLoop({
              apiKey: groqApiKey,
              model: body.model || GROQ_MODEL_CHAIN[0],
              systemPrompt,
              messages,
              state,
            })
          : await runGeminiAgentLoop({
              apiKey: geminiApiKey,
              model: body.model || "gemini-3.1-flash-lite",
              systemPrompt,
              messages,
              state,
            });

      const { cleanReply, suggestions } = stripSuggestions(result.reply);
      const fallbackReply = state.stagedPersona
        ? state.stagedAction === "update"
          ? `Ready to update "${state.stagedPersona.name}".`
          : `Here is "${state.stagedPersona.name}" ready for review.`
        : state.avatarOptions.length > 0
        ? "Pick an avatar style below!"
        : "How would you like to shape this character?";

      return NextResponse.json({
        success: true,
        mode: "chat",
        provider,
        model: result.model,
        reply: cleanReply || fallbackReply,
        suggestions,
        toolsUsed: state.toolsUsed,
        avatarOptions: state.avatarOptions,
        actionType: state.stagedAction,
        personaId: state.stagedPersona?.id || null,
        persona: state.stagedPersona,
      });
    }

    // ── Legacy One-Shot Generation Mode ──────────────────────────
    const userPrompt = `Character description: ${description}\nTimestamp for unique id: ${Date.now()}`;
    let out = "";
    let usedModel = "";
    if (provider === "groq") {
      const chain = [body.model, ...GROQ_MODEL_CHAIN]
        .filter(Boolean)
        .filter((m, i, a) => a.indexOf(m) === i);
      let lastErr = "";
      for (const m of chain.length ? chain : GROQ_MODEL_CHAIN) {
        try {
          const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${groqApiKey}` },
            body: JSON.stringify({
              model: m,
              temperature: 0.5,
              messages: [
                { role: "system", content: ONE_SHOT_SYSTEM },
                { role: "user", content: userPrompt },
              ],
            }),
          });
          if (!res.ok) throw new Error(`Groq ${m} failed (${res.status})`);
          const d = await res.json();
          out = (d.choices?.[0]?.message?.content || "").trim();
          if (out) {
            usedModel = m;
            break;
          }
        } catch (e) {
          lastErr = e instanceof Error ? e.message : String(e);
        }
      }
      if (!out) {
        return NextResponse.json({ error: `AI generation failed: ${lastErr}` }, { status: 502 });
      }
    } else {
      const model = resolveGeminiTextModel(body.model || "gemini-3.1-flash-lite");
      const res = await callGeminiGenerateText({
        apiKey: geminiApiKey,
        model,
        systemPrompt: ONE_SHOT_SYSTEM,
        messages: [{ role: "user", content: userPrompt }],
        temperature: 0.5,
      });
      out = res.text.replace(/^```[a-z]*\n?/i, "").replace(/```$/i, "").trim();
      usedModel = res.model;
    }

    const map = parsePersonaMap(out);
    if (!map) {
      return NextResponse.json(
        { error: "AI did not return valid persona JSON. Please retry with a clearer description." },
        { status: 502 }
      );
    }
    const firstId = Object.keys(map)[0];
    return NextResponse.json({
      success: true,
      provider,
      model: usedModel,
      personaId: firstId,
      persona: map[firstId],
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Agent request failed" },
      { status: 500 }
    );
  }
}
