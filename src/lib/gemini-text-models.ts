/**
 * Active Free-Tier Text-to-Text Models Registry (Capability-Ordered)
 *
 * Ordered by capability from flagship reasoning down to high-quota / lightweight models,
 * synced with Google AI Studio Free Tier limits (RPM / TPM / RPD).
 */

export interface GeminiTextModelInfo {
  id: string;
  name: string;
  rpm: number;
  tpm: string;
  rpd: string;
  badge: string;
  label: string;
  supportsAudioInput: boolean;
  isGemma?: boolean;
}

export const GEMINI_TEXT_MODELS: readonly GeminiTextModelInfo[] = [
  {
    id: "gemini-helium",
    name: "Gemini Helium",
    rpm: 5,
    tpm: "250K",
    rpd: "20",
    badge: "Top Tier",
    label: "Gemini Helium (5 RPM • 20 RPD • Top Capability)",
    supportsAudioInput: true,
  },
  {
    id: "gemini-4-hydrogen",
    name: "Gemini 4 Hydrogen",
    rpm: 5,
    tpm: "250K",
    rpd: "20",
    badge: "Top Tier",
    label: "Gemini 4 Hydrogen (5 RPM • 20 RPD • Top Capability)",
    supportsAudioInput: true,
  },
  {
    id: "gemini-3.8-flash",
    name: "Gemini 3.8 Flash",
    rpm: 5,
    tpm: "250K",
    rpd: "20",
    badge: "3.8 Flagship",
    label: "Gemini 3.8 Flash (5 RPM • 20 RPD • 3.8 Flagship)",
    supportsAudioInput: true,
  },
  {
    id: "gemini-3.6-flash",
    name: "Gemini 3.6 Flash",
    rpm: 5,
    tpm: "250K",
    rpd: "20",
    badge: "3.6 Balanced",
    label: "Gemini 3.6 Flash (5 RPM • 20 RPD)",
    supportsAudioInput: true,
  },
  {
    id: "gemini-3-flash-preview",
    name: "Gemini 3 Flash",
    rpm: 5,
    tpm: "250K",
    rpd: "20",
    badge: "3.0 Preview",
    label: "Gemini 3 Flash (5 RPM • 20 RPD)",
    supportsAudioInput: true,
  },
  {
    id: "gemini-3.5-flash-lite",
    name: "Gemini 3.5 Flash Lite",
    rpm: 15,
    tpm: "250K",
    rpd: "500",
    badge: "500 RPD",
    label: "Gemini 3.5 Flash Lite (15 RPM • 500 RPD • High Quota)",
    supportsAudioInput: true,
  },
  {
    id: "gemini-3.1-flash-lite",
    name: "Gemini 3.1 Flash Lite",
    rpm: 15,
    tpm: "250K",
    rpd: "500",
    badge: "500 RPD • Recommended",
    label: "Gemini 3.1 Flash Lite (15 RPM • 500 RPD • Recommended)",
    supportsAudioInput: true,
  },
  {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    rpm: 5,
    tpm: "250K",
    rpd: "20",
    badge: "2.5 Stable",
    label: "Gemini 2.5 Flash (5 RPM • 20 RPD)",
    supportsAudioInput: true,
  },
  {
    id: "gemini-2.5-flash-lite",
    name: "Gemini 2.5 Flash Lite",
    rpm: 10,
    tpm: "250K",
    rpd: "20",
    badge: "2.5 Lite",
    label: "Gemini 2.5 Flash Lite (10 RPM • 20 RPD)",
    supportsAudioInput: true,
  },
  {
    id: "gemma-4-31b-it",
    name: "Gemma 4 31B",
    rpm: 30,
    tpm: "16K",
    rpd: "14.4K",
    badge: "14.4K RPD",
    label: "Gemma 4 31B (30 RPM • 14.4K RPD • Massive Quota)",
    supportsAudioInput: false,
    isGemma: true,
  },
  {
    id: "gemma-4-26b-a4b-it",
    name: "Gemma 4 26B",
    rpm: 30,
    tpm: "16K",
    rpd: "14.4K",
    badge: "14.4K RPD • Fast MoE",
    label: "Gemma 4 26B (30 RPM • 14.4K RPD • Fast MoE)",
    supportsAudioInput: false,
    isGemma: true,
  },
] as const;

export const GEMINI_AUDIO_FLASH_MODELS = GEMINI_TEXT_MODELS.filter(
  (m) => m.supportsAudioInput
);

export interface GroqTextModelInfo {
  id: string;
  name: string;
  rpm: number;
  rpd: string;
  tpm: string;
  tpd: string;
  badge: string;
  label: string;
}

export const GROQ_TEXT_MODELS: readonly GroqTextModelInfo[] = [
  {
    id: "openai/gpt-oss-120b",
    name: "GPT-OSS 120B",
    rpm: 30,
    rpd: "1K",
    tpm: "8K",
    tpd: "200K",
    badge: "Top Capability",
    label: "GPT-OSS 120B (30 RPM • 1K RPD • 8K TPM • Top Capability)",
  },
  {
    id: "qwen/qwen3.8-27b",
    name: "Qwen 3.8 27B",
    rpm: 30,
    rpd: "1K",
    tpm: "8K",
    tpd: "200K",
    badge: "Multilingual",
    label: "Qwen 3.8 27B (30 RPM • 1K RPD • 8K TPM • Multilingual)",
  },
  {
    id: "openai/gpt-oss-20b",
    name: "GPT-OSS 20B",
    rpm: 30,
    rpd: "1K",
    tpm: "8K",
    tpd: "200K",
    badge: "Fast",
    label: "GPT-OSS 20B (30 RPM • 1K RPD • 8K TPM • Fast)",
  },
] as const;

export const GROQ_EXTRA_TEST_MODELS: readonly GroqTextModelInfo[] = [
  {
    id: "openai/gpt-oss-safeguard-20b",
    name: "GPT-OSS Safeguard 20B",
    rpm: 3,
    rpd: "1K",
    tpm: "2K",
    tpd: "200K",
    badge: "Safety Guard",
    label: "GPT-OSS Safeguard 20B (3 RPM • 1K RPD • 2K TPM)",
  },
  {
    id: "meta-llama/llama-prompt-guard-2-86m",
    name: "Llama Prompt Guard 2 86M",
    rpm: 30,
    rpd: "14.4K",
    tpm: "15K",
    tpd: "500K",
    badge: "Prompt Guard",
    label: "Llama Prompt Guard 2 86M (30 RPM • 14.4K RPD)",
  },
  {
    id: "meta-llama/llama-prompt-guard-2-22m",
    name: "Llama Prompt Guard 2 22M",
    rpm: 30,
    rpd: "14.4K",
    tpm: "15K",
    tpd: "500K",
    badge: "Prompt Guard",
    label: "Llama Prompt Guard 2 22M (30 RPM • 14.4K RPD)",
  },
] as const;

export const GROQ_MODEL_CHAIN = GROQ_TEXT_MODELS.map((m) => m.id);

const ACTIVE_TEXT_ID_SET = new Set<string>(GEMINI_TEXT_MODELS.map((m) => m.id));
const ACTIVE_AUDIO_ID_SET = new Set<string>(
  GEMINI_AUDIO_FLASH_MODELS.map((m) => m.id)
);

const LEGACY_TEXT_MODEL_ALIASES: Record<string, string> = {
  "gemini-3-flash": "gemini-3-flash-preview",
  "gemini-3.5-flash": "gemini-3.6-flash",
  "gemini-3.7-flash": "gemini-3.8-flash",
  "gemini-1.5-flash": "gemini-2.5-flash-lite",
  "gemma-4-31b": "gemma-4-31b-it",
  "gemma-4-26b": "gemma-4-26b-a4b-it",
};

export function resolveGeminiTextModel(modelId?: string | null): string {
  const clean = (modelId || "").trim();
  if (ACTIVE_TEXT_ID_SET.has(clean)) return clean;
  if (LEGACY_TEXT_MODEL_ALIASES[clean]) return LEGACY_TEXT_MODEL_ALIASES[clean];
  return "gemini-3.1-flash-lite";
}

export function resolveGeminiAudioModel(engine?: string | null): string {
  const clean = (engine || "").trim();
  if (clean === "gemini-3.5-transcribe") return "gemini-3.5-transcribe";
  if (ACTIVE_AUDIO_ID_SET.has(clean)) return clean;
  const aliased = LEGACY_TEXT_MODEL_ALIASES[clean];
  if (aliased && ACTIVE_AUDIO_ID_SET.has(aliased)) return aliased;
  return "gemini-3.1-flash-lite";
}

const GEMINI_404_FALLBACKS: Record<string, string> = {
  "gemini-3-flash-preview": "gemini-3-flash",
};

export interface GeminiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface GeminiGenerateResult {
  text: string;
  model: string;
  latencyMs: number;
  usageMetadata?: Record<string, unknown>;
}

/**
 * Shared Gemini / Gemma REST helper with automatic Gemma system-instruction
 * fallback and 3-flash preview/GA fallback.
 */
export async function callGeminiGenerateText(params: {
  apiKey: string;
  model: string;
  messages: GeminiChatMessage[];
  systemPrompt?: string;
  temperature?: number;
  timeoutMs?: number;
}): Promise<GeminiGenerateResult> {
  let targetModel = resolveGeminiTextModel(params.model);
  const temperature = params.temperature ?? 0.3;
  const timeoutMs = params.timeoutMs ?? 60000;
  const startTime = Date.now();

  const buildPayload = (useSystemInstruction: boolean) => {
    const sysText = (params.systemPrompt || "").trim();
    const contents = params.messages.map((m, idx) => {
      const role = m.role === "assistant" ? "model" : "user";
      const text =
        !useSystemInstruction && sysText && idx === 0 && role === "user"
          ? `${sysText}\n\n${m.content}`
          : m.content;
      return { role, parts: [{ text }] };
    });

    const body: Record<string, unknown> = {
      contents,
      generationConfig: { temperature },
    };
    if (useSystemInstruction && sysText) {
      body.system_instruction = { parts: [{ text: sysText }] };
    }
    return body;
  };

  const invoke = async (modelId: string, useSystemInstruction: boolean) => {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${params.apiKey}`;
    try {
      return await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(useSystemInstruction)),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      if (e instanceof Error && e.name === "TimeoutError") {
        throw new Error(`Gemini ${modelId} timed out after ${Math.round(timeoutMs / 1000)}s`);
      }
      throw e;
    }
  };

  const isGemma = targetModel.startsWith("gemma-");
  let res = await invoke(targetModel, !isGemma);

  // If 400 complains about system/developer instruction, retry with system prepended
  if (!res.ok && res.status === 400 && !isGemma && params.systemPrompt?.trim()) {
    const previewErr = await res.clone().json().catch(() => ({}));
    const errText = JSON.stringify(previewErr).toLowerCase();
    if (errText.includes("developer instruction") || errText.includes("system_instruction")) {
      res = await invoke(targetModel, false);
    }
  }

  // Fallback for alias differences (e.g. gemini-3-flash-preview vs gemini-3-flash)
  if (!res.ok && res.status === 404 && GEMINI_404_FALLBACKS[targetModel]) {
    targetModel = GEMINI_404_FALLBACKS[targetModel];
    res = await invoke(targetModel, !targetModel.startsWith("gemma-"));
  }

  const latencyMs = Date.now() - startTime;

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    const rawMsg: string =
      errJson?.error?.message || `Gemini ${targetModel} failed (${res.status})`;
    const err = new Error(
      res.status === 429
        ? `${rawMsg} (Rate limit / quota reached on ${targetModel} — try another model or wait)`
        : `[${res.status}] ${rawMsg}`
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const text =
    data.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p?.text || "")
      .join("\n")
      .trim() || "";

  return {
    text,
    model: targetModel,
    latencyMs,
    usageMetadata: data.usageMetadata,
  };
}
