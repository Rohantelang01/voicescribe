// ─────────────────────────────────────────────────────────────
// tts-projects.ts
// Multi-Project API Key Pool & Quota Manager for Google Gemini & Groq
// 100% Client-side LocalStorage — No Hardcoded Keys, Dynamic Projects
// ─────────────────────────────────────────────────────────────

export const TTS_MODELS = [
  {
    id: "gemini-3.8-flash-tts",
    name: "Gemini 3.8 Flash TTS",
    badge: "Latest Flagship",
    dailyLimit: 10,
    speedNote: "3 RPM • 10 RPD • Studio fidelity",
    // Flagship long-form: "rock-solid voice and room-tone stability" for audiobooks/studio narration.
    // Tested: 17-min single request, clean output.
    safeTargetWords: 1800,
    safeMaxWords: 2070,
    limitNote: "Flagship long-form — stable up to ~15 min single requests (3 RPM • 10 RPD).",
  },
  {
    id: "gemini-3.8-flash-lite-tts",
    name: "Gemini 3.8 Flash-Lite TTS",
    badge: "Ultra-Light",
    dailyLimit: 10,
    speedNote: "3 RPM • 10 RPD • Lightweight",
    safeTargetWords: 700,
    safeMaxWords: 805,
    limitNote: "Modern lightweight workhorse — safe up to ~5 min single requests (3 RPM • 10 RPD).",
  },
  {
    id: "gemini-3.1-flash-tts-preview",
    name: "Gemini 3.1 Flash TTS",
    badge: "Expressive",
    dailyLimit: 10,
    speedNote: "3 RPM • 10 RPD • Expressive cues",
    safeTargetWords: 360,
    safeMaxWords: 414,
    limitNote: "Preview model — official docs warn of drift beyond a few minutes (3 RPM • 10 RPD).",
  },
  {
    id: "gemini-2.5-flash-tts",
    name: "Gemini 2.5 Flash TTS",
    badge: "Fast & Stable",
    dailyLimit: 10,
    speedNote: "3 RPM • 10 RPD • Fast 2.5",
    safeTargetWords: 300,
    safeMaxWords: 345,
    limitNote: "Fast 2.5 Flash tier — long single requests may cut off (3 RPM • 10 RPD).",
  },
  {
    id: "canopylabs/orpheus-v1-english",
    name: "Groq Orpheus v1 English TTS",
    badge: "Groq • 100 RPD",
    dailyLimit: 100,
    speedNote: "10 RPM • 100 RPD • 1.2K TPM • English Only",
    safeTargetWords: 200,
    safeMaxWords: 240,
    limitNote: "Groq English TTS (10 RPM • 100 RPD • 1.2K TPM / 3.6K TPD) — English scripts only.",
  },
] as const;

export type TTSModelId = (typeof TTS_MODELS)[number]["id"];
const DEFAULT_TTS_MODEL_ID: TTSModelId = "gemini-3.8-flash-tts";
const DEFAULT_MODEL_MIGRATION_KEY = "voicescribe.defaultModel38.v1";

export interface TTSModelLimits {
  targetWords: number;
  maxWords: number;
  note: string;
  modelName: string;
}

const FALLBACK_LIMITS: TTSModelLimits = {
  targetWords: 360,
  maxWords: 414,
  note: "Default safe chunk.",
  modelName: "TTS",
};

/** Selected (ya box-override) model ke hisab se safe per-part limits. Unknown id → fallback. */
export function getTTSLimits(modelId: string): TTSModelLimits {
  const m = TTS_MODELS.find((x) => x.id === modelId);
  if (!m) return FALLBACK_LIMITS;
  return {
    targetWords: m.safeTargetWords,
    maxWords: m.safeMaxWords,
    note: m.limitNote,
    modelName: m.name,
  };
}

export interface ModelUsageStats {
  requestsCount: number;
  tokensUsed: number;
  audioSeconds: number;
}

export interface ProjectDailyUsage {
  cycleDate: string;
  models: Record<string, ModelUsageStats>;
}

export interface TTSProject {
  id: string;
  name: string;
  apiKey: string;
  dailyUsage: ProjectDailyUsage;
}

export const STT_MODELS = [
  {
    id: "groq-whisper-turbo",
    name: "Groq Whisper v3 Turbo",
    provider: "groq" as const,
    badge: "Ultra Fast • Default",
    speedNote: "Word timestamps • Free tier friendly",
  },
  {
    id: "groq-whisper-v3",
    name: "Groq Whisper Large v3",
    provider: "groq" as const,
    badge: "Most Accurate",
    speedNote: "Best for noisy or complex audio",
  },
  {
    id: "gemini-3.5-transcribe",
    name: "Gemini 3.5 Transcribe",
    provider: "gemini" as const,
    badge: "Dedicated STT",
    speedNote: "3 RPM • 25 RPD • Low quota",
  },
  {
    id: "gemini-3.1-flash-lite",
    name: "Gemini 3.1 Flash Lite",
    provider: "gemini" as const,
    badge: "500 RPD • High Quota",
    speedNote: "15 RPM • 500 RPD • Direct SRT",
  },
  {
    id: "gemini-3.5-flash-lite",
    name: "Gemini 3.5 Flash Lite",
    provider: "gemini" as const,
    badge: "500 RPD",
    speedNote: "15 RPM • 500 RPD • Direct SRT",
  },
  {
    id: "gemini-3.8-flash",
    name: "Gemini 3.8 Flash",
    provider: "gemini" as const,
    badge: "3.8 Flagship",
    speedNote: "5 RPM • 20 RPD • Multimodal audio",
  },
  {
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    provider: "gemini" as const,
    badge: "2.5 Stable",
    speedNote: "5 RPM • 20 RPD • Multimodal audio",
  },
] as const;

export type STTModelId = (typeof STT_MODELS)[number]["id"];
export const DEFAULT_TEXT_PROVIDER = "groq" as const;
export const DEFAULT_TEXT_MODEL = "openai/gpt-oss-120b";
export const DEFAULT_STT_MODEL: STTModelId = "groq-whisper-turbo";

export interface TTSPoolState {
  activeProjectId: string;
  selectedModel: TTSModelId;
  defaultTextProvider?: "groq" | "gemini";
  defaultTextModel?: string;
  defaultSttModel?: string;
  projects: TTSProject[];
  groqApiKey: string;
}

const STORAGE_KEY = "audio_studio_tts_pool_v2";

/**
 * Google AI Studio daily quotas reset at Midnight Pacific Time (08:00 UTC / 1:30 PM IST).
 */
export function getCurrentQuotaCycleId(): string {
  const now = new Date();
  const resetAligned = new Date(now.getTime() - 8 * 60 * 60 * 1000);
  return resetAligned.toISOString().slice(0, 10);
}

export function createInitialModelUsage(): Record<string, ModelUsageStats> {
  const usage: Record<string, ModelUsageStats> = {};
  TTS_MODELS.forEach((m) => {
    usage[m.id] = { requestsCount: 0, tokensUsed: 0, audioSeconds: 0 };
  });
  return usage;
}

export function createNewProject(name?: string): TTSProject {
  const currentCycle = getCurrentQuotaCycleId();
  const id = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    name: name || `Gemini Key ${id.slice(-4)}`,
    apiKey: "",
    dailyUsage: {
      cycleDate: currentCycle,
      models: createInitialModelUsage(),
    },
  };
}

export function getDefaultProjects(): TTSProject[] {
  const currentCycle = getCurrentQuotaCycleId();
  return [
    {
      id: "proj-1",
      name: "Google Cloud Project 1",
      apiKey: "",
      dailyUsage: {
        cycleDate: currentCycle,
        models: createInitialModelUsage(),
      },
    },
    {
      id: "proj-2",
      name: "Google Cloud Project 2",
      apiKey: "",
      dailyUsage: {
        cycleDate: currentCycle,
        models: createInitialModelUsage(),
      },
    },
  ];
}

const LEGACY_MODEL_ALIASES: Record<string, TTSModelId> = {
  "gemini-2.5-flash-preview-tts": "gemini-2.5-flash-tts",
  "gemini-2.5-pro-preview-tts": "gemini-3.8-flash-tts",
  "gemini-2.5-pro-tts": "gemini-3.8-flash-tts",
};

export function loadTTSPoolState(): TTSPoolState {
  if (typeof window === "undefined") {
    return {
      activeProjectId: "proj-1",
      selectedModel: DEFAULT_TTS_MODEL_ID,
      defaultTextProvider: DEFAULT_TEXT_PROVIDER,
      defaultTextModel: DEFAULT_TEXT_MODEL,
      defaultSttModel: DEFAULT_STT_MODEL,
      projects: getDefaultProjects(),
      groqApiKey: "",
    };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const currentCycle = getCurrentQuotaCycleId();

    if (!raw) {
      const defaultState: TTSPoolState = {
        activeProjectId: "proj-1",
        selectedModel: DEFAULT_TTS_MODEL_ID,
        defaultTextProvider: DEFAULT_TEXT_PROVIDER,
        defaultTextModel: DEFAULT_TEXT_MODEL,
        defaultSttModel: DEFAULT_STT_MODEL,
        projects: getDefaultProjects(),
        groqApiKey: "",
      };
      saveTTSPoolState(defaultState);
      return defaultState;
    }

    const state = JSON.parse(raw) as TTSPoolState;
    let modified = false;

    if (!state.projects || state.projects.length === 0) {
      state.projects = getDefaultProjects();
      modified = true;
    }

    if (state.groqApiKey === undefined) {
      state.groqApiKey = "";
      modified = true;
    }

    if (state.defaultTextProvider !== "groq" && state.defaultTextProvider !== "gemini") {
      state.defaultTextProvider = DEFAULT_TEXT_PROVIDER;
      modified = true;
    }

    if (!state.defaultTextModel || typeof state.defaultTextModel !== "string") {
      state.defaultTextModel = DEFAULT_TEXT_MODEL;
      modified = true;
    }

    if (!state.defaultSttModel || typeof state.defaultSttModel !== "string") {
      state.defaultSttModel = DEFAULT_STT_MODEL;
      modified = true;
    }

    state.projects.forEach((proj) => {
      if (!proj.dailyUsage || proj.dailyUsage.cycleDate !== currentCycle) {
        proj.dailyUsage = {
          cycleDate: currentCycle,
          models: createInitialModelUsage(),
        };
        modified = true;
      } else {
        TTS_MODELS.forEach((m) => {
          if (!proj.dailyUsage.models[m.id]) {
            proj.dailyUsage.models[m.id] = { requestsCount: 0, tokensUsed: 0, audioSeconds: 0 };
            modified = true;
          }
        });
      }
    });

    if (!state.activeProjectId || !state.projects.some((p) => p.id === state.activeProjectId)) {
      state.activeProjectId = state.projects[0].id;
      modified = true;
    }

    const mappedModel = LEGACY_MODEL_ALIASES[state.selectedModel as string];
    if (mappedModel) {
      state.selectedModel = mappedModel;
      modified = true;
    } else if (!state.selectedModel || !TTS_MODELS.some((m) => m.id === state.selectedModel)) {
      state.selectedModel = DEFAULT_TTS_MODEL_ID;
      modified = true;
    }

    // One-time migration: switch default model to Gemini 3.8 Flash TTS without losing saved keys
    if (!localStorage.getItem(DEFAULT_MODEL_MIGRATION_KEY)) {
      state.selectedModel = DEFAULT_TTS_MODEL_ID;
      localStorage.setItem(DEFAULT_MODEL_MIGRATION_KEY, "1");
      modified = true;
    }

    if (modified) {
      saveTTSPoolState(state);
    }

    return state;
  } catch (err) {
    console.error("Failed to parse TTS pool state:", err);
    return {
      activeProjectId: "proj-1",
      selectedModel: DEFAULT_TTS_MODEL_ID,
      projects: getDefaultProjects(),
      groqApiKey: "",
    };
  }
}

export function saveTTSPoolState(state: TTSPoolState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error("Failed to save TTS pool state:", err);
  }
}

export function validateApiKeyUniqueness(
  targetProjectId: string,
  newKey: string,
  projects: TTSProject[]
): string | null {
  const trimmedKey = newKey.trim();
  if (!trimmedKey) return null;

  const duplicate = projects.find(
    (p) => p.id !== targetProjectId && p.apiKey.trim() === trimmedKey
  );

  if (duplicate) {
    return `Duplicate Key: This API key is already assigned to "${duplicate.name}". Each entry must have a unique Google Cloud Project key!`;
  }

  return null;
}

export function recordGenerationUsage(
  state: TTSPoolState,
  projectId: string,
  modelId: string,
  tokensUsed: number,
  audioSeconds: number
): TTSPoolState {
  const currentCycle = getCurrentQuotaCycleId();
  const nextProjects = state.projects.map((proj) => {
    if (proj.id !== projectId) return proj;

    let usage = proj.dailyUsage;
    if (!usage || usage.cycleDate !== currentCycle) {
      usage = {
        cycleDate: currentCycle,
        models: createInitialModelUsage(),
      };
    }

    const currentModelStats = usage.models[modelId] || {
      requestsCount: 0,
      tokensUsed: 0,
      audioSeconds: 0,
    };

    const nextModelStats: ModelUsageStats = {
      requestsCount: currentModelStats.requestsCount + 1,
      tokensUsed: currentModelStats.tokensUsed + tokensUsed,
      audioSeconds: currentModelStats.audioSeconds + audioSeconds,
    };

    return {
      ...proj,
      dailyUsage: {
        ...usage,
        models: {
          ...usage.models,
          [modelId]: nextModelStats,
        },
      },
    };
  });

  const nextState: TTSPoolState = {
    ...state,
    projects: nextProjects,
  };

  saveTTSPoolState(nextState);
  return nextState;
}

export function getRemainingRequests(
  project: TTSProject,
  modelId: string,
  dailyLimit: number = 10
): number {
  const currentCycle = getCurrentQuotaCycleId();
  if (!project.dailyUsage || project.dailyUsage.cycleDate !== currentCycle) {
    return dailyLimit;
  }
  const used = project.dailyUsage.models[modelId]?.requestsCount || 0;
  return Math.max(0, dailyLimit - used);
}
