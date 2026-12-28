"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  X,
  ArrowLeft,
  Sparkles,
  Save,
  Trash2,
  Download,
  Upload,
  RotateCcw,
  Plus,
  Volume2,
  Copy,
  Check,
  Bot,
  Clipboard,
  Wand2,
  ListMusic,
  Loader2,
  AlertCircle,
  Shuffle,
  Search,
  User,
  Settings,
  Sliders,
  Send,
  Key,
  Wrench,
} from "lucide-react";
import {
  PersonaConfig,
  GEMINI_VOICES,
  DEFAULT_PERSONAS,
  DesignedVoiceRecord,
  loadDesignedVoices,
  saveDesignedVoice,
  deleteDesignedVoice,
  saveSinglePersona,
  deletePersona,
  exportPersonasToJson,
  importPersonasFromJson,
  resetPersonasToDefaults,
} from "@/lib/personas";
import {
  PERSONA_BUILDER_PROMPT,
  PERSONA_BUILDER_PROMPT_FILENAME,
} from "@/lib/persona-builder-prompt";
import { GEMINI_TEXT_MODELS, GROQ_TEXT_MODELS } from "@/lib/gemini-text-models";
import type { TTSPoolState } from "@/lib/tts-projects";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

interface PersonaModalProps {
  isOpen: boolean;
  fullScreen?: boolean;
  onClose: () => void;
  currentPersona: PersonaConfig;
  allPersonas: Record<string, PersonaConfig>;
  onPersonasChange: (updatedPersonas: Record<string, PersonaConfig>, activeId: string) => void;
  poolState: TTSPoolState;
  onOpenKeys: () => void;
}

type ModalSection = "profile" | "voice" | "ai" | "design";

interface AvatarChoice {
  url: string;
  style: string;
  seed: string;
}

interface BuilderChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  persona?: PersonaConfig | null;
  actionType?: "create" | "update" | null;
  suggestions?: string[];
  toolsUsed?: string[];
  avatarOptions?: AvatarChoice[];
}

const AVATAR_STYLES = [
  { id: "adventurer", name: "Adventurer" },
  { id: "bottts", name: "Robots" },
  { id: "lorelei", name: "Vector Art" },
  { id: "fun-emoji", name: "Emojis" },
  { id: "avataaars", name: "Illustrated" },
  { id: "pixel-art", name: "Pixel Art" },
];

const CHAT_STARTERS = [
  "Compare all characters",
  "Best voice for fast Shorts",
  "Create a calm narrator",
];

const INPUT_AUTOCOMPLETE_HINTS = [
  "Compare all saved characters and voices",
  "Suggest the best female voice for documentaries",
  "Suggest the best male voice for tech Shorts",
  "Make the current character faster and more energetic",
  "Switch the current character to a deeper voice",
  "Female, early 20s, warm and energetic",
  "Male, mid 30s, authoritative tone",
  "Give the current character a robot avatar",
  "Create a calm bedtime storyteller",
  "Build the character now",
];

const getShortTone = (tone: string) => tone.split("—")[0]?.trim() || tone;

const makeRandomSeeds = () =>
  Array.from({ length: 10 }, () => Math.random().toString(36).substring(2, 9));

export default function PersonaModal(props: PersonaModalProps) {
  if (!props.isOpen) return null;
  return (
    <PersonaModalContent
      key={`${props.currentPersona.id}-${props.poolState.activeProjectId}-${props.fullScreen ? "page" : "modal"}`}
      {...props}
    />
  );
}

function PersonaModalContent({
  fullScreen = false,
  onClose,
  currentPersona,
  allPersonas,
  onPersonasChange,
  poolState,
  onOpenKeys,
}: PersonaModalProps) {
  const [formData, setFormData] = useState<PersonaConfig>(currentPersona);
  const [isEditingExisting, setIsEditingExisting] = useState(
    () => !!allPersonas[currentPersona.id]
  );
  const [activeSection, setActiveSection] = useState<ModalSection>("profile");
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // DiceBear Avatar Playground state
  const [avatarStyle, setAvatarStyle] = useState("adventurer");
  const [seeds, setSeeds] = useState<string[]>(() => makeRandomSeeds());
  const [showEmojiInput, setShowEmojiInput] = useState(false);

  // Voice picker filters
  const [voiceSearch, setVoiceSearch] = useState("");
  const [voiceGender, setVoiceGender] = useState<"All" | "Female" | "Male">("All");

  // Voice Design (Gemini 3.8 Voices API) state
  const [vdProjectId, setVdProjectId] = useState(poolState.activeProjectId);
  const [vdModel, setVdModel] = useState<"gemini-3.8-flash-tts" | "gemini-3.8-flash-lite-tts">("gemini-3.8-flash-tts");
  const [vdDisplayName, setVdDisplayName] = useState(currentPersona.name || "Custom Voice");
  const [vdLanguage, setVdLanguage] = useState("hi-IN");
  const [vdGender, setVdGender] = useState<"male" | "female" | "neutral">(
    currentPersona.gender === "Male" ? "male" : "female"
  );
  const [vdPitch, setVdPitch] = useState<"auto" | "low" | "medium" | "high">("auto");
  const [vdAccent, setVdAccent] = useState("Indian");
  const [vdAgeHint, setVdAgeHint] = useState(currentPersona.perceivedAge || "");
  const [vdBaseVoice, setVdBaseVoice] = useState("");
  const [vdPrompt, setVdPrompt] = useState("");
  const [vdLoading, setVdLoading] = useState(false);
  const [vdError, setVdError] = useState<string | null>(null);
  const [vdResult, setVdResult] = useState<{
    voiceId: string;
    displayName: string;
    gender?: string;
    pitch?: string;
    accent?: string;
    effectivePrompt?: string;
    sampleAudioDataUrl: string | null;
    durationSeconds: number;
  } | null>(null);
  const [vdSampleText, setVdSampleText] = useState(
    "Welcome back! Today we're starting a brand-new episode."
  );
  const [vdTestingSample, setVdTestingSample] = useState(false);
  const [vdTestAudioUrl, setVdTestAudioUrl] = useState<string | null>(null);
  const [vdSavedNotice, setVdSavedNotice] = useState<string | null>(null);
  const [savedDesignedVoices, setSavedDesignedVoices] = useState<DesignedVoiceRecord[]>(() =>
    loadDesignedVoices()
  );
  const [vdBusyVoiceId, setVdBusyVoiceId] = useState<string | null>(null);
  const [vdListLoading, setVdListLoading] = useState(false);
  const [vdLibSearch, setVdLibSearch] = useState("");
  const [vdLibGender, setVdLibGender] = useState("all");
  const [vdLibPitch, setVdLibPitch] = useState("all");
  const [vdLibType, setVdLibType] = useState("all");
  const [vdLibraryVoices, setVdLibraryVoices] = useState<
    Array<{
      id: string;
      displayName: string;
      type: string;
      languageCode: string;
      gender: string;
      pitch?: string;
      accent?: string;
      description?: string;
      isCustom?: boolean;
    }>
  >([]);

  // AI Character Agent state
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [aiMessages, setAiMessages] = useState<BuilderChatMessage[]>(() => {
    const count = Object.keys(allPersonas).length;
    const customCount = loadDesignedVoices().length;
    return [
      {
        id: "welcome",
        role: "assistant",
        content: `I have full access to all ${count} saved characters, 30 built-in voices, and ${customCount} custom voices. Ask me to compare voices, edit "${currentPersona.name}", or build a new character.`,
        suggestions: CHAT_STARTERS,
      },
    ];
  });
  const [aiProvider, setAiProvider] = useState<"groq" | "gemini">(
    () => poolState.defaultTextProvider || "groq"
  );
  const [aiGroqModel, setAiGroqModel] = useState<string>(() =>
    poolState.defaultTextProvider === "groq" &&
    GROQ_TEXT_MODELS.some((m) => m.id === poolState.defaultTextModel)
      ? (poolState.defaultTextModel as string)
      : GROQ_TEXT_MODELS[0].id
  );
  const [aiGeminiModel, setAiGeminiModel] = useState<string>(() =>
    poolState.defaultTextProvider === "gemini" &&
    GEMINI_TEXT_MODELS.some((m) => m.id === poolState.defaultTextModel)
      ? (poolState.defaultTextModel as string)
      : "gemini-3.1-flash-lite"
  );
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const msgCounterRef = useRef(0);

  // Paste JSON modal state
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pastedJsonText, setPastedJsonText] = useState("");
  const [pasteJsonError, setPasteJsonError] = useState<string | null>(null);

  useEffect(() => {
    if (activeSection === "ai") {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [aiMessages, aiGenerating, activeSection]);

  const showToast = (msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 2500);
  };

  const generatedAvatars = useMemo(
    () => seeds.map((seed) => `https://api.dicebear.com/7.x/${avatarStyle}/svg?seed=${seed}`),
    [avatarStyle, seeds]
  );

  const filteredVoices = useMemo(() => {
    const q = voiceSearch.trim().toLowerCase();
    return GEMINI_VOICES.filter((v) => {
      if (voiceGender !== "All" && v.gender !== voiceGender) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.tone.toLowerCase().includes(q) ||
        v.bestFor.toLowerCase().includes(q)
      );
    });
  }, [voiceSearch, voiceGender]);

  const activeVoiceInfo = useMemo(
    () => GEMINI_VOICES.find((v) => v.id === formData.baseVoice) || null,
    [formData.baseVoice]
  );

  const isBuiltIn = !!(formData.isBuiltIn || DEFAULT_PERSONAS[formData.id]);

  // ── Voice Design Handlers ─────────────────────────────────────
  const buildDefaultVoiceDesignPrompt = () => {
    setVdGender(formData.gender === "Male" ? "male" : "female");
    setVdAgeHint(formData.perceivedAge || "");
    setVdDisplayName(formData.name || "Custom Voice");
    const parts = [
      formData.perceivedAge ? `A ${formData.perceivedAge}-year-old` : "A",
      formData.gender.toLowerCase(),
      vdAccent !== "Auto" ? `${vdAccent.toLowerCase()}` : "",
      (formData.title || "narrator").toLowerCase(),
      formData.pacingNote ? `with ${formData.pacingNote}` : "with crisp, natural articulation.",
    ].filter(Boolean);
    setVdPrompt(parts.join(" "));
  };

  const applyVdStarter = (preset: "tech-male" | "story-female" | "doc-deep") => {
    if (preset === "tech-male") {
      setVdDisplayName("Rohan Tech");
      setVdGender("male");
      setVdPitch("medium");
      setVdAccent("Indian");
      setVdAgeHint("26");
      setVdLanguage("hi-IN");
      setVdBaseVoice("");
      setVdPrompt(
        "A 26-year-old upbeat Indian male tech explainer with crisp diction, warm friendly energy, lively intonation, quick pacing, and occasional natural chuckles."
      );
    } else if (preset === "story-female") {
      setVdDisplayName("Arya Storyteller");
      setVdGender("female");
      setVdPitch("medium");
      setVdAccent("Indian");
      setVdAgeHint("24");
      setVdLanguage("hi-IN");
      setVdBaseVoice("");
      setVdPrompt(
        "A 24-year-old warm, curious Indian female storyteller with rich chest resonance, confident pacing, clear articulation, and subtle suspenseful pauses."
      );
    } else {
      setVdDisplayName("Deep Documentary");
      setVdGender("male");
      setVdPitch("low");
      setVdAccent("Neutral");
      setVdAgeHint("42");
      setVdLanguage("en-US");
      setVdBaseVoice("");
      setVdPrompt(
        "A 42-year-old deep baritone male documentary narrator with a calm, authoritative, steady cadence and clean studio warmth."
      );
    }
  };

  const getSelectedVdApiKey = () => {
    const proj =
      poolState.projects.find((p) => p.id === vdProjectId) || poolState.projects[0];
    return proj?.apiKey?.trim() || "";
  };

  const handleDesignVoice = async () => {
    const apiKey = getSelectedVdApiKey();
    if (!apiKey) {
      setVdError("No Gemini API key found for the selected project.");
      return;
    }
    if (!vdPrompt.trim()) {
      setVdError("Enter a voice description first.");
      return;
    }
    setVdLoading(true);
    setVdError(null);
    setVdResult(null);
    setVdTestAudioUrl(null);
    setVdSavedNotice(null);
    try {
      const res = await fetch("/api/design-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "design",
          apiKey,
          model: vdModel,
          displayName: vdDisplayName.trim() || formData.name || "Custom Voice",
          gender: vdGender,
          pitch: vdPitch === "auto" ? undefined : vdPitch,
          accent: vdAccent === "Auto" ? undefined : vdAccent,
          ageHint: vdAgeHint.trim() || undefined,
          languageCode: vdLanguage,
          baseVoice: vdBaseVoice || undefined,
          prompt: vdPrompt.trim(),
          store: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(`[${res.status}] ${data.error || "Voice Design API failed"}`);
      }
      setVdResult({
        voiceId: data.voiceId,
        displayName: data.displayName,
        gender: data.gender,
        pitch: data.pitch,
        accent: data.accent,
        effectivePrompt: data.effectivePrompt,
        sampleAudioDataUrl: data.sampleAudioDataUrl,
        durationSeconds: data.durationSeconds || 0,
      });

      const updatedList = saveDesignedVoice({
        voiceId: data.voiceId,
        displayName: data.displayName,
        model: vdModel,
        languageCode: vdLanguage,
        prompt: data.effectivePrompt || vdPrompt.trim(),
        sampleAudioDataUrl: data.sampleAudioDataUrl,
        createdAt: Date.now(),
      });
      setSavedDesignedVoices(updatedList);
      setVdSavedNotice(`Created ${data.displayName} (${vdGender.toUpperCase()})`);
    } catch (err: unknown) {
      setVdError(err instanceof Error ? err.message : "Voice Design failed");
    } finally {
      setVdLoading(false);
    }
  };

  const handleFetchVoicePreview = async (voiceId: string) => {
    const apiKey = getSelectedVdApiKey();
    if (!apiKey) {
      setVdError("No Gemini API key found.");
      return;
    }
    setVdBusyVoiceId(voiceId);
    setVdError(null);
    try {
      const res = await fetch("/api/design-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "get", apiKey, voiceId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load voice preview");
      if (data.sampleAudioDataUrl) {
        const existing = savedDesignedVoices.find((s) => s.voiceId === voiceId);
        const updatedList = saveDesignedVoice({
          voiceId,
          displayName: existing?.displayName || data.voice?.displayName || voiceId,
          model: existing?.model || vdModel,
          languageCode: existing?.languageCode || data.voice?.languageCode || vdLanguage,
          prompt: existing?.prompt || data.voice?.prompt || "",
          sampleAudioDataUrl: data.sampleAudioDataUrl,
          createdAt: existing?.createdAt || 0,
        });
        setSavedDesignedVoices(updatedList);
        setVdSavedNotice("Loaded audition preview audio");
      } else {
        setVdError("No stored sample audio available for this voice.");
      }
    } catch (err: unknown) {
      setVdError(err instanceof Error ? err.message : "Failed to load preview");
    } finally {
      setVdBusyVoiceId(null);
    }
  };

  const handleDeleteDesignedVoiceRemote = async (voiceId: string, deleteFromGoogle: boolean) => {
    const label = deleteFromGoogle
      ? `Delete "${voiceId}" permanently from Google servers AND this app?`
      : `Remove "${voiceId}" from local list only?`;
    if (!confirm(label)) return;

    if (deleteFromGoogle) {
      const apiKey = getSelectedVdApiKey();
      if (!apiKey) {
        setVdError("No Gemini API key found to delete from Google.");
        return;
      }
      setVdBusyVoiceId(voiceId);
      setVdError(null);
      try {
        const res = await fetch("/api/design-voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "delete", apiKey, voiceId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Failed to delete voice from Google");
        setVdSavedNotice("Deleted from Google project & local list");
      } catch (err: unknown) {
        setVdError(err instanceof Error ? err.message : "Delete failed");
        setVdBusyVoiceId(null);
        return;
      }
      setVdBusyVoiceId(null);
    }

    setSavedDesignedVoices(deleteDesignedVoice(voiceId));
    setVdLibraryVoices((prev) => prev.filter((v) => v.id !== voiceId));
    if (vdResult?.voiceId === voiceId) setVdResult(null);
    showToast(deleteFromGoogle ? "Deleted from Google" : "Removed locally");
  };

  const handleTestDesignedVoiceSample = async (voiceId: string) => {
    const apiKey = getSelectedVdApiKey();
    if (!apiKey) {
      setVdError("No Gemini API key found.");
      return;
    }
    if (!vdSampleText.trim()) return;
    setVdTestingSample(true);
    setVdError(null);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: vdSampleText.trim(),
          voiceName: voiceId,
          model: vdModel,
          apiKey,
          directorPrompt: vdPrompt.trim() || formData.directorPrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sample test failed");
      setVdTestAudioUrl(data.audioDataUrl);
    } catch (err: unknown) {
      setVdError(err instanceof Error ? err.message : "Sample test failed");
    } finally {
      setVdTestingSample(false);
    }
  };

  const handleApplyAndSaveToCurrent = (voiceId: string) => {
    const updatedPersona: PersonaConfig = { ...formData, baseVoice: voiceId };
    setFormData(updatedPersona);
    const updatedAll = saveSinglePersona(updatedPersona);
    onPersonasChange(updatedAll, updatedPersona.id);
    setVdSavedNotice(`Applied "${voiceId}" to ${updatedPersona.name}`);
    showToast(`Applied voice to ${updatedPersona.name}`);
  };

  const handleSaveAsNewCharacter = (voiceId: string, displayName: string, promptText?: string) => {
    const cleanName = (displayName || "Designed Voice").trim();
    const newId = `persona_${Date.now()}`;
    const avatarSeed = encodeURIComponent(cleanName);
    const newPersona: PersonaConfig = {
      id: newId,
      name: cleanName,
      title: "Custom Designed Voice",
      domain: formData.domain || "Shorts & Reels",
      gender: formData.gender || "Female",
      perceivedAge: formData.perceivedAge || "25",
      avatarUrl: `https://api.dicebear.com/7.x/${avatarStyle}/svg?seed=${avatarSeed}`,
      avatarEmoji: "🎨",
      baseVoice: voiceId,
      pacingNote: formData.pacingNote || "Natural Shorts pace (~155 WPM).",
      directorPrompt: promptText || formData.directorPrompt || `Warm, expressive delivery for ${cleanName}.`,
      templates: [
        {
          id: `template_${Date.now()}`,
          title: `${cleanName} Sample`,
          topic: "Shorts",
          text: vdSampleText.trim() || "Welcome back! Today we're starting a brand-new episode.",
        },
      ],
      isBuiltIn: false,
    };
    const updatedAll = saveSinglePersona(newPersona);
    onPersonasChange(updatedAll, newPersona.id);
    setFormData(newPersona);
    setIsEditingExisting(true);
    setVdSavedNotice(`Created "${cleanName}"`);
    showToast(`Created "${cleanName}"`);
  };

  const handleListApiVoices = async () => {
    const apiKey = getSelectedVdApiKey();
    if (!apiKey) {
      setVdError("No Gemini API key found.");
      return;
    }
    setVdListLoading(true);
    setVdError(null);
    try {
      const res = await fetch("/api/design-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "list",
          apiKey,
          search: vdLibSearch.trim() || undefined,
          filterGender: vdLibGender,
          filterPitch: vdLibPitch,
          filterType: vdLibType,
          pageSize: 100,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(`[${res.status}] ${data.error || "Failed to list voices"}`);
      const list = (data.voices || []) as Array<{
        id: string;
        displayName: string;
        type: string;
        languageCode: string;
        gender: string;
        pitch?: string;
        accent?: string;
        description?: string;
        prompt?: string;
        isCustom?: boolean;
      }>;
      setVdLibraryVoices(list);
      let nextSaved = loadDesignedVoices();
      for (const lv of list) {
        if (lv.isCustom && lv.id && !nextSaved.some((s) => s.voiceId === lv.id)) {
          nextSaved = saveDesignedVoice({
            voiceId: lv.id,
            displayName: lv.displayName || lv.id,
            model: vdModel,
            languageCode: lv.languageCode || "en-US",
            prompt: lv.prompt || "",
            sampleAudioDataUrl: null,
            createdAt: Date.now(),
          });
        }
      }
      setSavedDesignedVoices(nextSaved);
    } catch (err: unknown) {
      setVdError(err instanceof Error ? err.message : "Failed to fetch voices");
    } finally {
      setVdListLoading(false);
    }
  };

  // ── Profile Handlers ──────────────────────────────────────────
  const handleStartNew = () => {
    const newId = `persona_${Date.now()}`;
    const avatarSeed = encodeURIComponent(newId);
    const newPersona: PersonaConfig = {
      id: newId,
      name: "New Character",
      title: "Voice Narrator",
      domain: "Shorts & Explainers",
      gender: "Female",
      perceivedAge: "25",
      avatarUrl: `https://api.dicebear.com/7.x/${avatarStyle}/svg?seed=${avatarSeed}`,
      avatarEmoji: "🎙️",
      baseVoice: "Kore",
      pacingNote: "Natural pace (~145 WPM), clear articulation.",
      directorPrompt:
        "Warm, clear, engaging narrator with natural conversational delivery. Steady pace (~145 WPM) with brief pauses at punctuation.",
      templates: [
        {
          id: `template_${Date.now()}`,
          title: "Sample Script",
          topic: "General",
          text: "Welcome back! Today we're exploring a fascinating topic you won't want to miss.",
        },
      ],
    };
    setFormData(newPersona);
    setIsEditingExisting(false);
    setActiveSection("profile");
  };

  const handleClone = () => {
    const baseName = (formData.name || "Character").replace(/\s+Copy(\s+\d+)?$/, "").trim();
    let cloneName = `${baseName} Copy`;
    const existingNames = new Set(Object.values(allPersonas).map((p) => p.name.toLowerCase()));
    let n = 2;
    while (existingNames.has(cloneName.toLowerCase())) {
      cloneName = `${baseName} Copy ${n}`;
      n += 1;
    }
    const ts = Date.now();
    const cloned: PersonaConfig = {
      ...formData,
      id: `persona_${ts}`,
      name: cloneName,
      templates: (formData.templates || []).map((t, i) => ({
        ...t,
        id: `template_${ts}_${i}`,
      })),
    };
    setFormData(cloned);
    setIsEditingExisting(false);
    setActiveSection("profile");
    showToast(`Cloned as "${cloneName}" — Save to keep`);
  };

  const handleSelectPersonaToEdit = (id: string) => {
    const next = allPersonas[id];
    if (!next) return;
    setFormData(next);
    setIsEditingExisting(true);
    setVdDisplayName(next.name);
  };

  const handleSave = () => {
    if (!formData.name.trim()) {
      alert("Please give this character a name.");
      return;
    }
    const updated = saveSinglePersona(formData);
    onPersonasChange(updated, formData.id);
    setIsEditingExisting(true);
    if (fullScreen) {
      showToast(`Saved "${formData.name}"`);
    } else {
      onClose();
    }
  };

  const handleDelete = () => {
    if (isBuiltIn) {
      alert(`${formData.name} is a built-in preset and cannot be deleted.`);
      return;
    }
    if (!confirm(`Delete "${formData.name}"?`)) return;
    const updated = deletePersona(formData.id);
    onPersonasChange(updated, "arya");
    if (fullScreen) {
      const next = updated.arya || Object.values(updated)[0];
      if (next) setFormData(next);
      showToast("Character deleted");
    } else {
      onClose();
    }
  };

  const handleExportJson = () => {
    const jsonStr = exportPersonasToJson();
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "voicescribe-characters.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Exported JSON");
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        const beforeIds = new Set(Object.keys(allPersonas));
        const result = importPersonasFromJson(text);
        if (result) {
          const freshIds = Object.keys(result).filter((k) => !beforeIds.has(k));
          const pick = freshIds[0] || Object.keys(result).pop()!;
          onPersonasChange(result, pick);
          setFormData(result[pick]);
          showToast(`Imported "${result[pick].name}"`);
        } else {
          alert("Invalid character JSON file.");
        }
      };
      reader.readAsText(e.target.files[0]);
    }
    e.target.value = "";
  };

  const handleDirectPasteImport = () => {
    setPasteJsonError(null);
    const text = pastedJsonText.trim();
    if (!text) {
      setPasteJsonError("Paste your JSON first.");
      return;
    }
    const beforeIds = new Set(Object.keys(allPersonas));
    const result = importPersonasFromJson(text);
    if (result) {
      const freshIds = Object.keys(result).filter((k) => !beforeIds.has(k));
      const pick = freshIds[0] || Object.keys(result).pop()!;
      onPersonasChange(result, pick);
      setFormData(result[pick]);
      setShowPasteModal(false);
      setPastedJsonText("");
      showToast(`Imported "${result[pick].name}"`);
    } else {
      setPasteJsonError("Invalid JSON format.");
    }
  };

  const handleResetDefaults = () => {
    if (confirm("Reset all characters to defaults?")) {
      const reset = resetPersonasToDefaults();
      onPersonasChange(reset, "arya");
      if (fullScreen) {
        setFormData(reset.arya);
        showToast("Reset to defaults");
      } else {
        onClose();
      }
    }
  };

  // ── AI Character Agent Handlers ───────────────────────────────
  const handleCopyBuilderPrompt = async () => {
    try {
      await navigator.clipboard.writeText(PERSONA_BUILDER_PROMPT);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1500);
    } catch {
      alert("Copy failed.");
    }
  };

  const handleDownloadBuilderPrompt = () => {
    const blob = new Blob([PERSONA_BUILDER_PROMPT], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = PERSONA_BUILDER_PROMPT_FILENAME;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSendChatMessage = async (overrideText?: string) => {
    const text = (overrideText ?? aiInput).trim();
    if (!text || aiGenerating) return;
    const hasGroq = !!poolState.groqApiKey?.trim();
    const activeProj =
      poolState.projects.find((p) => p.id === poolState.activeProjectId) || poolState.projects[0];
    const hasGemini = !!activeProj?.apiKey?.trim();
    if (!hasGroq && !hasGemini) {
      setAiError("Add an API key first.");
      onOpenKeys();
      return;
    }

    msgCounterRef.current += 1;
    const userMsg: BuilderChatMessage = {
      id: `u_${msgCounterRef.current}`,
      role: "user",
      content: text,
    };
    const nextHistory = [...aiMessages, userMsg];
    setAiMessages(nextHistory);
    if (!overrideText) setAiInput("");
    setAiGenerating(true);
    setAiError(null);

    try {
      const allPersonasSummary = Object.values(allPersonas).map((p) => ({
        id: p.id,
        name: p.name,
        title: p.title,
        domain: p.domain,
        gender: p.gender,
        perceivedAge: p.perceivedAge,
        baseVoice: p.baseVoice,
        pacingNote: p.pacingNote,
        directorPrompt: p.directorPrompt,
        avatarUrl: p.avatarUrl,
        avatarEmoji: p.avatarEmoji,
        isBuiltIn: p.isBuiltIn,
        templates: p.templates || [],
        templatesCount: p.templates?.length || 0,
      }));

      const designedSummary = savedDesignedVoices.map((v) => ({
        voiceId: v.voiceId,
        displayName: v.displayName,
        languageCode: v.languageCode,
        prompt: v.prompt,
      }));

      const res = await fetch("/api/build-persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chat",
          messages: nextHistory
            .filter((m) => m.id !== "welcome")
            .map((m) => ({ role: m.role, content: m.content })),
          allPersonas: allPersonasSummary,
          designedVoices: designedSummary,
          currentDraft: formData,
          provider: hasGroq ? aiProvider : "gemini",
          model: (hasGroq ? aiProvider : "gemini") === "gemini" ? aiGeminiModel : aiGroqModel,
          groqApiKey: poolState.groqApiKey || "",
          geminiApiKey: activeProj?.apiKey || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Agent request failed");

      let generated: PersonaConfig | null = null;
      const actionType: "create" | "update" | null = data.actionType || null;
      if (data.persona) {
        const avatarSeed = encodeURIComponent(
          (data.persona.name || data.personaId || "character").trim()
        );
        const existingTarget = allPersonas[data.persona.id];
        generated = {
          ...data.persona,
          avatarUrl:
            data.persona.avatarUrl ||
            existingTarget?.avatarUrl ||
            `https://api.dicebear.com/7.x/${avatarStyle}/svg?seed=${avatarSeed}`,
          templates:
            data.persona.templates?.length
              ? data.persona.templates
              : existingTarget?.templates || [],
          isBuiltIn: Boolean(DEFAULT_PERSONAS[data.persona.id]),
        };
      }

      msgCounterRef.current += 1;
      const replyId = `a_${msgCounterRef.current}`;
      const replySuggestions = Array.isArray(data.suggestions)
        ? data.suggestions.filter((s: unknown): s is string => typeof s === "string" && !!s.trim())
        : [];
      const toolsUsed = Array.isArray(data.toolsUsed)
        ? data.toolsUsed.filter((t: unknown): t is string => typeof t === "string" && !!t.trim())
        : [];
      const avatarOptions = Array.isArray(data.avatarOptions)
        ? (data.avatarOptions as AvatarChoice[]).filter((a) => typeof a?.url === "string")
        : [];
      setAiMessages((prev) => [
        ...prev,
        {
          id: replyId,
          role: "assistant",
          content: data.reply || (generated ? `Ready: "${generated.name}".` : "Done."),
          persona: generated,
          actionType,
          suggestions: replySuggestions,
          toolsUsed,
          avatarOptions,
        },
      ]);
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "Agent request failed");
    } finally {
      setAiGenerating(false);
    }
  };

  const handleApplyChatPersona = (p: PersonaConfig, saveImmediately = false) => {
    setFormData(p);
    setIsEditingExisting(!!allPersonas[p.id]);
    if (saveImmediately) {
      const updated = saveSinglePersona(p);
      onPersonasChange(updated, p.id);
      setIsEditingExisting(true);
      showToast(`Saved "${p.name}"`);
    } else {
      showToast(`Loaded "${p.name}" for review`);
    }
    setActiveSection("profile");
  };

  const handleResetAiChat = () => {
    const count = Object.keys(allPersonas).length;
    const customCount = savedDesignedVoices.length;
    setAiMessages([
      {
        id: "welcome",
        role: "assistant",
        content: `I have full access to all ${count} saved characters, 30 built-in voices, and ${customCount} custom voices. Ask me to compare voices, edit "${formData.name}", or build a new character.`,
        suggestions: CHAT_STARTERS,
      },
    ]);
    setAiError(null);
    setAiInput("");
  };

  const navTabs: { id: ModalSection; label: string; icon: React.ReactNode }[] = [
    { id: "profile", label: "Settings", icon: <Settings className="w-4 h-4" /> },
    { id: "voice", label: "Voice", icon: <Volume2 className="w-4 h-4" /> },
    { id: "ai", label: "AI Agent", icon: <Sparkles className="w-4 h-4" /> },
    { id: "design", label: "Create Voice", icon: <Wand2 className="w-4 h-4" /> },
  ];

  const inputClass =
    "w-full bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-4 py-3 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all";
  const labelClass =
    "block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2";

  const shell = (
    <div
      className={
        fullScreen
          ? "min-h-screen w-full bg-[#faf7f2] dark:bg-[#0f131a] text-slate-900 dark:text-slate-100 flex flex-col"
          : "relative w-full max-w-[1280px] max-h-[94vh] bg-[#faf7f2] dark:bg-[#0f131a] border border-slate-200 dark:border-slate-800/90 rounded-3xl shadow-2xl overflow-hidden flex flex-col text-slate-900 dark:text-slate-100"
      }
    >
      {/* Top Bar (Clean LearningWay Single-Row Header) */}
      <header className="sticky top-0 z-30 shrink-0 h-[68px] px-5 sm:px-8 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#141922]/95 backdrop-blur-md">
        <div className="max-w-[1360px] mx-auto h-full flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700/80 text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
            >
              {fullScreen ? <ArrowLeft className="w-4 h-4" /> : <X className="w-4 h-4" />}
              <span className="hidden sm:inline">{fullScreen ? "Studio" : "Close"}</span>
            </button>

            <h1 className="font-bold text-lg tracking-tight text-slate-900 dark:text-white truncate">Settings</h1>

            {Object.keys(allPersonas).length > 1 && (
              <select
                value={allPersonas[formData.id] ? formData.id : ""}
                onChange={(e) => e.target.value && handleSelectPersonaToEdit(e.target.value)}
                className="hidden md:block bg-slate-100 dark:bg-[#1c2330] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-3 py-1.5 text-sm font-medium text-slate-800 dark:text-slate-200 outline-none cursor-pointer hover:border-slate-500"
                title="Switch character"
              >
                {!allPersonas[formData.id] && <option value="">Unsaved Draft</option>}
                {Object.values(allPersonas).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto scrollbar-none">
            {navTabs.map((t) => {
              const active = activeSection === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveSection(t.id)}
                  className={`relative flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? "text-slate-900 dark:text-white bg-slate-200/80 dark:bg-white/10"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/5"
                  }`}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  {active && (
                    <span className="absolute left-3 right-3 -bottom-[1px] h-[2.5px] rounded-full bg-blue-500" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={onOpenKeys}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700/80 text-amber-600 dark:text-amber-400 text-sm font-semibold transition-colors cursor-pointer shrink-0"
              title="API Keys"
            >
              <Key className="w-4 h-4" />
              <span className="hidden sm:inline">Keys</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main 2-Column Body */}
      <div className={fullScreen ? "flex-1 py-5 px-5 sm:px-8" : "flex-1 overflow-y-auto p-6 sm:p-8"}>
        <div className="max-w-[1360px] mx-auto grid grid-cols-1 lg:grid-cols-[350px_1fr] gap-6 items-start">
          {/* ── LEFT COLUMN: Compact Zero-Scroll Profile Summary Card ─────────────── */}
          <aside className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-sm dark:shadow-xl space-y-3.5 lg:sticky lg:top-[84px]">
            {/* Compact Avatar + Name Row */}
            <div className="flex items-center gap-3.5 pb-3.5 border-b border-slate-200/80 dark:border-slate-800/80">
              <div className="relative shrink-0">
                <div className="h-16 w-16 rounded-2xl overflow-hidden bg-gradient-to-br from-blue-500 to-indigo-600 border-2 border-white dark:border-[#252f40] shadow-md flex items-center justify-center">
                  {formData.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={formData.avatarUrl}
                      alt={formData.name || "Character"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-3xl">{formData.avatarEmoji || "🎙️"}</span>
                  )}
                </div>
                <span
                  className={`absolute -bottom-1 -right-1 text-[9.5px] font-bold px-1.5 py-0.5 rounded-full border-2 border-white dark:border-[#181e28] text-white leading-none ${
                    isBuiltIn ? "bg-purple-600" : "bg-blue-600"
                  }`}
                >
                  {isBuiltIn ? "Preset" : "Custom"}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white leading-snug truncate">
                  {formData.name || "Unnamed"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2 leading-snug">
                  {formData.title || "Voice Narrator"}
                </p>
              </div>
            </div>

            {/* Compact 2-Row Character Details */}
            <div className="bg-slate-50 dark:bg-[#12161e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-2.5 space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white dark:bg-[#181e28] border border-slate-200/70 dark:border-slate-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Age</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {formData.perceivedAge || "—"}
                  </span>
                </div>
                <div className="bg-white dark:bg-[#181e28] border border-slate-200/70 dark:border-slate-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Gender</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">{formData.gender}</span>
                </div>
              </div>
              <div className="bg-white dark:bg-[#181e28] border border-slate-200/70 dark:border-slate-800 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 shrink-0">Domain</span>
                <span className="font-bold text-slate-800 dark:text-slate-200 truncate text-right">
                  {formData.domain || "—"}
                </span>
              </div>
            </div>

            {/* 2-Col Tinted Stats */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setActiveSection("voice")}
                className="bg-blue-500/10 hover:bg-blue-500/15 border border-blue-500/25 rounded-2xl py-2.5 px-3 text-center transition-colors cursor-pointer"
              >
                <div className="text-base font-extrabold text-blue-600 dark:text-blue-400 truncate">
                  {activeVoiceInfo ? activeVoiceInfo.name : "Custom"}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-0.5">
                  Voice
                </div>
              </button>
              <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl py-2.5 px-3 text-center">
                <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                  {Object.keys(allPersonas).length}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-0.5">
                  Characters
                </div>
              </div>
            </div>

            {/* Primary Action Buttons */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleSave}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-md active:scale-[0.98] transition-all cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save Persona
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleStartNew}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 shadow-sm active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Persona
                </button>
                <button
                  type="button"
                  onClick={handleClone}
                  title="Duplicate current character"
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-100 bg-slate-100 dark:bg-[#222937] hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-200 dark:border-slate-700/80 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Clone
                </button>
              </div>
            </div>

            {/* Highlighted AI Quick Access */}
            <div className="space-y-2 pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
              <div className="flex items-center justify-between px-0.5">
                <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Quick Access
                </h3>
                <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded-full bg-violet-500/15 text-violet-700 dark:text-violet-300">
                  AI Tools
                </span>
              </div>

              <button
                type="button"
                onClick={() => setActiveSection("ai")}
                className="w-full flex items-center justify-between gap-2 py-2 px-3 rounded-xl text-left border border-violet-300/80 dark:border-violet-500/40 bg-gradient-to-r from-violet-500/12 via-fuchsia-500/10 to-indigo-500/12 hover:from-violet-500/20 hover:to-indigo-500/20 transition-all cursor-pointer active:scale-[0.99]"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Bot className="w-3.5 h-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">
                      Build Character with AI
                    </span>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      Chat to design voice &amp; tone
                    </span>
                  </span>
                </span>
                <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyBuilderPrompt}
                  title="Copy prompt for ChatGPT, Claude, or Gemini"
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    copiedPrompt
                      ? "bg-emerald-500/15 border-emerald-400 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                      : "bg-slate-50 dark:bg-[#12161e] hover:bg-blue-50 dark:hover:bg-blue-500/15 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-300"
                  }`}
                >
                  {copiedPrompt ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{copiedPrompt ? "Copied!" : "Copy Prompt"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection("design")}
                  title="Open Gemini Voice Design Studio"
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-bold bg-slate-50 dark:bg-[#12161e] hover:bg-emerald-50 dark:hover:bg-emerald-500/15 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-300 transition-all cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span className="truncate">Create Voice</span>
                </button>
              </div>
            </div>

            {/* Compact JSON Utilities */}
            <div className="grid grid-cols-4 gap-1.5 pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
              <button
                type="button"
                onClick={handleExportJson}
                title="Export JSON"
                className="flex flex-col items-center gap-1 py-1.5 rounded-xl bg-slate-50 dark:bg-[#12161e] hover:bg-slate-100 dark:hover:bg-[#222937] border border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export</span>
              </button>
              <label
                title="Upload .json"
                className="flex flex-col items-center gap-1 py-1.5 rounded-xl bg-slate-50 dark:bg-[#12161e] hover:bg-slate-100 dark:hover:bg-[#222937] border border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload</span>
                <input type="file" accept=".json" onChange={handleImportJson} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => {
                  setShowPasteModal(true);
                  setPasteJsonError(null);
                }}
                title="Paste JSON"
                className="flex flex-col items-center gap-1 py-1.5 rounded-xl bg-slate-50 dark:bg-[#12161e] hover:bg-slate-100 dark:hover:bg-[#222937] border border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <Clipboard className="w-3.5 h-3.5" />
                <span>Paste</span>
              </button>
              <button
                type="button"
                onClick={handleResetDefaults}
                title="Reset defaults"
                className="flex flex-col items-center gap-1 py-1.5 rounded-xl bg-slate-50 dark:bg-[#12161e] hover:bg-rose-50 dark:hover:bg-rose-500/10 border border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 text-[11px] font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            {/* Footer Back / Delete Row */}
            <div className={`grid gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80 ${isEditingExisting && formData.id !== "arya" ? "grid-cols-2" : "grid-cols-1"}`}>
              <button
                type="button"
                onClick={onClose}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300/70 dark:border-slate-700/70 active:scale-[0.98] transition-all cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {fullScreen ? "Back to Studio" : "Cancel"}
              </button>

              {isEditingExisting && formData.id !== "arya" && (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200 dark:border-rose-500/30 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>
          </aside>

          {/* ── RIGHT COLUMN: Stacked Clean Cards ─────────────── */}
          <div className="space-y-6 min-w-0">
            {/* 1. PROFILE */}
            {activeSection === "profile" && (
              <>
                <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-xl space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                      <Sparkles className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                      Avatar Playground
                    </h3>
                    <div className="flex items-center gap-2.5">
                      <select
                        value={avatarStyle}
                        onChange={(e) => setAvatarStyle(e.target.value)}
                        className="bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-3 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
                      >
                        {AVATAR_STYLES.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setSeeds(makeRandomSeeds())}
                        className="flex items-center gap-2 bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 text-sm font-semibold py-2 px-3.5 rounded-xl active:scale-95 transition-all cursor-pointer"
                      >
                        <Shuffle className="w-4 h-4" />
                        Shuffle
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowEmojiInput(!showEmojiInput)}
                        className="bg-slate-50 dark:bg-[#12161e] hover:bg-slate-100 dark:hover:bg-[#222937] border border-slate-300/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 text-base py-1.5 px-3 rounded-xl cursor-pointer"
                        title="Use emoji instead"
                      >
                        {formData.avatarEmoji || "🎙️"}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-3 p-4 bg-slate-50 dark:bg-[#12161e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl">
                    {generatedAvatars.map((avUrl, idx) => {
                      const isCurrent = formData.avatarUrl === avUrl;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setFormData({ ...formData, avatarUrl: avUrl })}
                          className={`relative aspect-square rounded-full overflow-hidden border-2 bg-slate-200/60 dark:bg-slate-800/60 transition-all hover:scale-110 active:scale-95 cursor-pointer ${
                            isCurrent
                              ? "border-indigo-500 ring-2 ring-indigo-500/30 scale-105"
                              : "border-slate-300/80 dark:border-slate-700/80 hover:border-indigo-400"
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={avUrl} alt={`Avatar ${idx + 1}`} className="w-full h-full object-cover" />
                          {isCurrent && (
                            <span className="absolute inset-0 bg-indigo-600/20 flex items-center justify-center">
                              <span className="bg-indigo-600 text-white rounded-full p-0.5">
                                <Check className="w-3 h-3" />
                              </span>
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {showEmojiInput && (
                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        value={formData.avatarEmoji || "🎙️"}
                        onChange={(e) =>
                          setFormData({ ...formData, avatarEmoji: e.target.value, avatarUrl: "" })
                        }
                        className="w-16 text-center text-2xl bg-slate-50 dark:bg-[#12161e] border border-slate-300 dark:border-slate-700 rounded-xl py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
                      />
                      <span className="text-sm text-slate-500 dark:text-slate-400">Custom emoji fallback</span>
                    </div>
                  )}
                </div>

                <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-xl space-y-5">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                    <User className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    Identity
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                    <div className="sm:col-span-6">
                      <label className={labelClass}>Name</label>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="e.g. Arya Short"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelClass}>Gender</label>
                      <select
                        value={formData.gender}
                        onChange={(e) =>
                          setFormData({ ...formData, gender: e.target.value as "Female" | "Male" })
                        }
                        className={inputClass}
                      >
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className={labelClass}>Age</label>
                      <input
                        type="text"
                        value={formData.perceivedAge}
                        onChange={(e) => setFormData({ ...formData, perceivedAge: e.target.value })}
                        placeholder="23"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>Title</label>
                      <input
                        type="text"
                        value={formData.title}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        placeholder="History Storyteller"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Domain</label>
                      <input
                        type="text"
                        value={formData.domain}
                        onChange={(e) => setFormData({ ...formData, domain: e.target.value })}
                        placeholder="History, Tech, Shorts"
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-xl space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                      <Sliders className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                      Voice Style
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveSection("voice")}
                      className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 text-blue-700 dark:text-blue-300 text-sm font-semibold transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" />
                      <span>
                        {activeVoiceInfo
                          ? `${activeVoiceInfo.name} · ${getShortTone(activeVoiceInfo.tone)}`
                          : formData.baseVoice}
                      </span>
                    </button>
                  </div>

                  <div>
                    <label className={labelClass}>Pacing (~WPM)</label>
                    <input
                      type="text"
                      value={formData.pacingNote}
                      onChange={(e) => setFormData({ ...formData, pacingNote: e.target.value })}
                      placeholder="Fast Shorts pace (~155 WPM)"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Director Prompt</label>
                    <textarea
                      value={formData.directorPrompt}
                      onChange={(e) =>
                        setFormData({ ...formData, directorPrompt: e.target.value })
                      }
                      rows={5}
                      placeholder="Tone, emotion, accent and pause instructions..."
                      className={`${inputClass} resize-y leading-relaxed`}
                    />
                  </div>
                </div>
              </>
            )}

            {/* 2. VOICE PICKER */}
            {activeSection === "voice" && (
              <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                    <Volume2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    Choose Voice
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection("design");
                      if (!vdPrompt.trim()) buildDefaultVoiceDesignPrompt();
                    }}
                    className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-purple-700 dark:text-purple-200 text-sm font-semibold cursor-pointer"
                  >
                    <Wand2 className="w-4 h-4" />
                    Create Voice
                  </button>
                </div>

                {!GEMINI_VOICES.some((v) => v.id === formData.baseVoice) && (
                  <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2 text-sm">
                    <span className="text-emerald-700 dark:text-emerald-300 font-semibold truncate">
                      Custom Voice: <span className="font-mono">{formData.baseVoice}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, baseVoice: "Kore" })}
                      className="text-emerald-700 dark:text-emerald-300 hover:underline font-semibold cursor-pointer shrink-0"
                    >
                      Reset to Kore
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={voiceSearch}
                      onChange={(e) => setVoiceSearch(e.target.value)}
                      placeholder="Search voice name or mood..."
                      className="w-full bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="flex items-center bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 rounded-xl p-1 gap-1">
                    {(["All", "Female", "Male"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setVoiceGender(g)}
                        className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                          voiceGender === g
                            ? "bg-blue-600 text-white"
                            : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {filteredVoices.map((v) => {
                    const selected = formData.baseVoice === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setFormData({ ...formData, baseVoice: v.id })}
                        title={`${v.tone}\nBest for: ${v.bestFor}`}
                        className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                          selected
                            ? "bg-blue-600/20 border-blue-500 ring-1 ring-blue-500/40"
                            : "bg-slate-50 dark:bg-[#12161e] border-slate-200 dark:border-slate-800/90 hover:border-slate-600"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-base text-slate-900 dark:text-white truncate">{v.name}</span>
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                              v.gender === "Female"
                                ? "bg-purple-500/20 text-purple-700 dark:text-purple-300"
                                : "bg-blue-500/20 text-blue-700 dark:text-blue-300"
                            }`}
                          >
                            {v.gender === "Female" ? "F" : "M"}
                          </span>
                        </div>
                        <div className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 truncate">
                          {getShortTone(v.tone)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. AI CHARACTER AGENT */}
            {activeSection === "ai" && (
              <>
                <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-xl flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800/80">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                        <Bot className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        Character AI Agent
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        Connected to {Object.keys(allPersonas).length} characters, 30 voices &amp; {savedDesignedVoices.length} custom voices
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        value={aiProvider}
                        onChange={(e) => setAiProvider(e.target.value as "groq" | "gemini")}
                        className="bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-3 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
                      >
                        <option value="groq">Groq</option>
                        <option value="gemini">Gemini</option>
                      </select>
                      {aiProvider === "groq" ? (
                        <select
                          value={aiGroqModel}
                          onChange={(e) => setAiGroqModel(e.target.value)}
                          className="bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 outline-none cursor-pointer max-w-[230px]"
                        >
                          {GROQ_TEXT_MODELS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <select
                          value={aiGeminiModel}
                          onChange={(e) => setAiGeminiModel(e.target.value)}
                          className="bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 outline-none cursor-pointer max-w-[230px]"
                        >
                          {GEMINI_TEXT_MODELS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={handleResetAiChat}
                        className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300/80 dark:border-slate-700/80 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {/* Chat Window */}
                  <div className="bg-slate-50 dark:bg-[#12161e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 min-h-[380px] max-h-[500px] overflow-y-auto space-y-4">
                    {aiMessages.map((msg) => {
                      const isUser = msg.role === "user";
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isUser ? "items-end" : "items-start"} gap-2.5`}
                        >
                          {!isUser && msg.toolsUsed && msg.toolsUsed.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 px-0.5">
                              {msg.toolsUsed.map((tool, idx) => (
                                <span
                                  key={`${msg.id}-tool-${idx}`}
                                  className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800/80 border border-slate-300/70 dark:border-slate-700/70 text-slate-700 dark:text-slate-300"
                                >
                                  <Wrench className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                                  {tool}
                                </span>
                              ))}
                            </div>
                          )}

                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap ${
                              isUser
                                ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-br-md"
                                : "bg-slate-100 dark:bg-[#1d2431] border border-slate-200 dark:border-slate-700/60 text-slate-900 dark:text-slate-100 rounded-bl-md"
                            }`}
                          >
                            {msg.content}
                          </div>

                          {msg.avatarOptions && msg.avatarOptions.length > 0 && (
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 p-3 rounded-2xl bg-white dark:bg-[#181e28] border border-slate-300/70 dark:border-slate-700/70 max-w-[460px]">
                              {msg.avatarOptions.map((opt) => {
                                const picked = formData.avatarUrl === opt.url;
                                return (
                                  <button
                                    key={opt.url}
                                    type="button"
                                    onClick={() => {
                                      setFormData((prev) => ({ ...prev, avatarUrl: opt.url }));
                                      showToast(`Selected ${opt.seed} avatar`);
                                    }}
                                    className={`relative aspect-square rounded-full overflow-hidden border-2 bg-slate-100 dark:bg-slate-800 transition-all hover:scale-110 active:scale-95 cursor-pointer ${
                                      picked
                                        ? "border-emerald-400 ring-2 ring-emerald-400/30"
                                        : "border-slate-300 dark:border-slate-700 hover:border-blue-400"
                                    }`}
                                    title={`${opt.style} · ${opt.seed}`}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={opt.url} alt={opt.seed} className="w-full h-full object-cover" />
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {msg.persona && (
                            <div className="w-full max-w-[420px] bg-white dark:bg-[#181e28] border border-emerald-500/40 rounded-2xl p-4 flex flex-col gap-3">
                              <div className="flex items-center gap-3.5">
                                <div className="w-14 h-14 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 shrink-0 flex items-center justify-center">
                                  {msg.persona.avatarUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={msg.persona.avatarUrl}
                                      alt={msg.persona.name}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <span className="text-2xl">{msg.persona.avatarEmoji || "🎙️"}</span>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2">
                                    <span className="text-base font-bold text-slate-900 dark:text-white truncate">
                                      {msg.persona.name}
                                    </span>
                                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 shrink-0">
                                      {msg.actionType === "update" ? "Update" : "New"}
                                    </span>
                                  </div>
                                  <div className="text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                    {msg.persona.gender} · {msg.persona.perceivedAge}y · {msg.persona.baseVoice}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleApplyChatPersona(msg.persona!, false)}
                                  className="flex-1 py-2 px-3 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold cursor-pointer"
                                >
                                  Review
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleApplyChatPersona(msg.persona!, true)}
                                  className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white text-sm font-bold cursor-pointer"
                                >
                                  {msg.actionType === "update" ? "Save Update" : "Save & Use"}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {aiGenerating && (
                      <div className="flex items-center gap-2.5 text-sm text-slate-500 dark:text-slate-400 px-1">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
                        <span>Thinking...</span>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Dynamic Auto-Suggestions */}
                  {(() => {
                    const typed = aiInput.trim().toLowerCase();
                    const typingMatches = typed
                      ? INPUT_AUTOCOMPLETE_HINTS.filter(
                          (h) => h.toLowerCase().includes(typed) && h.toLowerCase() !== typed
                        ).slice(0, 3)
                      : [];
                    const lastAssistant = [...aiMessages]
                      .reverse()
                      .find((m) => m.role === "assistant");
                    const chipList = typingMatches.length
                      ? typingMatches
                      : lastAssistant?.suggestions || [];
                    if (aiGenerating || chipList.length === 0) return null;
                    return (
                      <div className="flex flex-wrap items-center gap-2">
                        {chipList.map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => handleSendChatMessage(chip)}
                            className="text-sm font-medium px-3.5 py-1.5 rounded-full bg-slate-50 dark:bg-[#12161e] hover:bg-blue-600/20 border border-slate-300/80 dark:border-slate-700/80 hover:border-blue-500/50 text-slate-800 dark:text-slate-200 hover:text-blue-200 transition-colors cursor-pointer"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    );
                  })()}

                  {aiError && <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">{aiError}</p>}

                  {/* Input Box */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSendChatMessage();
                    }}
                    className="flex items-center gap-2.5"
                  >
                    <input
                      type="text"
                      value={aiInput}
                      onChange={(e) => setAiInput(e.target.value)}
                      placeholder="Ask to compare voices, edit a character, or create a new one..."
                      disabled={aiGenerating}
                      className="flex-1 bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-4 py-3 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        handleSendChatMessage(
                          "Generate the final character JSON now from our conversation."
                        )
                      }
                      disabled={aiGenerating || aiMessages.length < 2}
                      className="px-4 py-3 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 disabled:opacity-40 text-purple-700 dark:text-purple-200 text-sm font-bold whitespace-nowrap cursor-pointer"
                    >
                      Build Now
                    </button>
                    <button
                      type="submit"
                      disabled={aiGenerating || !aiInput.trim()}
                      className="w-12 h-12 rounded-xl flex items-center justify-center bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-40 text-white shrink-0 cursor-pointer"
                      title="Send"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </form>
                </div>

                {/* Compact External AI Tools Row */}
                <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                    Or use ChatGPT / Claude / Gemini
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleCopyBuilderPrompt}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      {copiedPrompt ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedPrompt ? "Copied" : "Copy Prompt"}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadBuilderPrompt}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      .txt
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPasteModal(true);
                        setPasteJsonError(null);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                    >
                      <Clipboard className="w-3.5 h-3.5" />
                      Paste JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPromptPreview(!showPromptPreview)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPromptPreview ? "Hide" : "Preview"}
                    </button>
                  </div>
                  {showPromptPreview && (
                    <pre className="w-full max-h-56 overflow-y-auto whitespace-pre-wrap text-xs font-mono bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 rounded-xl p-4 text-slate-700 dark:text-slate-300 leading-relaxed mt-1">
                      {PERSONA_BUILDER_PROMPT}
                    </pre>
                  )}
                </div>
              </>
            )}

            {/* 4. VOICE DESIGN 3.8 (Official v1beta/voices Studio) */}
            {activeSection === "design" && (
              <>
                <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-xl space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-slate-800/80">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
                        <Wand2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                        Create Voice
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        {vdBaseVoice
                          ? `Remixing base voice "${vdBaseVoice}"`
                          : "Create a persistent custom voice with explicit gender, pitch, accent & language"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => applyVdStarter("tech-male")}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-blue-600/20 border border-slate-300 dark:border-slate-700 hover:border-blue-500/40 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Male Tech
                      </button>
                      <button
                        type="button"
                        onClick={() => applyVdStarter("story-female")}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-purple-600/20 border border-slate-300 dark:border-slate-700 hover:border-purple-500/40 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Female Story
                      </button>
                      <button
                        type="button"
                        onClick={() => applyVdStarter("doc-deep")}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-emerald-600/20 border border-slate-300 dark:border-slate-700 hover:border-emerald-500/40 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Deep Doc
                      </button>
                      <button
                        type="button"
                        onClick={buildDefaultVoiceDesignPrompt}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-600 text-slate-900 dark:text-slate-100 text-xs font-semibold cursor-pointer"
                      >
                        From Settings
                      </button>
                    </div>
                  </div>

                  {/* Row 1: Project, Model, Name */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className={labelClass}>API Project</label>
                      <select
                        value={vdProjectId}
                        onChange={(e) => setVdProjectId(e.target.value)}
                        className={inputClass}
                      >
                        {poolState.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} {p.apiKey.trim() ? "✓" : "(No Key)"}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Model</label>
                      <select
                        value={vdModel}
                        onChange={(e) =>
                          setVdModel(e.target.value as "gemini-3.8-flash-tts" | "gemini-3.8-flash-lite-tts")
                        }
                        className={inputClass}
                      >
                        <option value="gemini-3.8-flash-tts">gemini-3.8-flash-tts</option>
                        <option value="gemini-3.8-flash-lite-tts">gemini-3.8-flash-lite-tts</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Voice Name</label>
                      <input
                        type="text"
                        value={vdDisplayName}
                        onChange={(e) => setVdDisplayName(e.target.value)}
                        placeholder="e.g. Rohan Tech"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Row 2: Explicit Vocal Identity Controls (fixes gender/accent mismatch!) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div>
                      <label className={labelClass}>Gender *</label>
                      <select
                        value={vdGender}
                        onChange={(e) => setVdGender(e.target.value as "male" | "female" | "neutral")}
                        className={inputClass}
                      >
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="neutral">Neutral</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Pitch</label>
                      <select
                        value={vdPitch}
                        onChange={(e) => setVdPitch(e.target.value as "auto" | "low" | "medium" | "high")}
                        className={inputClass}
                      >
                        <option value="auto">Auto</option>
                        <option value="low">Low (Deep)</option>
                        <option value="medium">Medium</option>
                        <option value="high">High (Bright)</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Accent</label>
                      <select
                        value={vdAccent}
                        onChange={(e) => setVdAccent(e.target.value)}
                        className={inputClass}
                      >
                        <option value="Indian">Indian</option>
                        <option value="Neutral">Neutral</option>
                        <option value="American">American</option>
                        <option value="British">British</option>
                        <option value="Auto">Auto</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Age (Optional)</label>
                      <input
                        type="text"
                        value={vdAgeHint}
                        onChange={(e) => setVdAgeHint(e.target.value)}
                        placeholder="e.g. 26"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Row 3: Language + Optional Remix Base Voice */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>Language</label>
                      <select
                        value={vdLanguage}
                        onChange={(e) => setVdLanguage(e.target.value)}
                        className={inputClass}
                      >
                        <option value="hi-IN">hi-IN (Hindi)</option>
                        <option value="en-IN">en-IN (Indian English)</option>
                        <option value="en-US">en-US (US English)</option>
                        <option value="en-GB">en-GB (UK English)</option>
                        <option value="mr-IN">mr-IN (Marathi)</option>
                        <option value="bn-IN">bn-IN (Bengali)</option>
                        <option value="ta-IN">ta-IN (Tamil)</option>
                        <option value="te-IN">te-IN (Telugu)</option>
                        <option value="gu-IN">gu-IN (Gujarati)</option>
                        <option value="pa-IN">pa-IN (Punjabi)</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Remix Base Voice (Optional)</label>
                      <select
                        value={vdBaseVoice}
                        onChange={(e) => setVdBaseVoice(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">None — Design from scratch</option>
                        {GEMINI_VOICES.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} ({v.gender} · {getShortTone(v.tone)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Prompt */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Voice Description Prompt
                      </label>
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/25 text-blue-700 dark:text-blue-300">
                        Locked: {vdGender.toUpperCase()}
                        {vdPitch !== "auto" ? ` · ${vdPitch.toUpperCase()}` : ""}
                        {vdAccent !== "Auto" ? ` · ${vdAccent}` : ""}
                        {` · ${vdLanguage}`}
                      </span>
                    </div>
                    <textarea
                      value={vdPrompt}
                      onChange={(e) => setVdPrompt(e.target.value)}
                      rows={3}
                      placeholder="1–2 crisp sentences describing timbre, texture, age, accent, and energy..."
                      className={inputClass}
                    />
                  </div>

                  {/* Action Row */}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleDesignVoice}
                      disabled={vdLoading}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white text-sm font-bold cursor-pointer"
                    >
                      {vdLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      {vdLoading ? "Designing..." : vdBaseVoice ? "Remix Voice" : "Create Voice"}
                    </button>
                    {vdBaseVoice && (
                      <button
                        type="button"
                        onClick={() => setVdBaseVoice("")}
                        className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-semibold cursor-pointer"
                      >
                        Clear Remix
                      </button>
                    )}
                    {!getSelectedVdApiKey() && (
                      <button
                        type="button"
                        onClick={onOpenKeys}
                        className="text-sm text-amber-600 dark:text-amber-400 hover:underline font-semibold ml-auto cursor-pointer"
                      >
                        + Add API Key
                      </button>
                    )}
                  </div>

                  {vdError && (
                    <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm flex items-start gap-2.5">
                      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                      <span className="break-words">{vdError}</span>
                    </div>
                  )}

                  {vdSavedNotice && (
                    <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-sm font-semibold flex items-center gap-2">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{vdSavedNotice}</span>
                    </div>
                  )}

                  {vdResult && (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#12161e] border border-emerald-500/35 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-bold text-slate-900 dark:text-white">{vdResult.displayName}</span>
                            {vdResult.gender && (
                              <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-700 dark:text-blue-300">
                                {vdResult.gender}
                              </span>
                            )}
                            {vdResult.pitch && (
                              <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-700 dark:text-purple-300">
                                {vdResult.pitch}
                              </span>
                            )}
                            {vdResult.accent && (
                              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-700 text-slate-800 dark:text-slate-200">
                                {vdResult.accent}
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-emerald-700 dark:text-emerald-300 mt-1 truncate">
                            {vdResult.voiceId}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleApplyAndSaveToCurrent(vdResult.voiceId)}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer"
                          >
                            Apply
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleSaveAsNewCharacter(
                                vdResult.voiceId,
                                vdResult.displayName,
                                vdResult.effectivePrompt || vdPrompt
                              )
                            }
                            className="px-3.5 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-sm font-bold cursor-pointer"
                          >
                            + Character
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDesignedVoiceRemote(vdResult.voiceId, true)}
                            disabled={vdBusyVoiceId === vdResult.voiceId}
                            className="p-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-700 dark:text-rose-300 cursor-pointer"
                            title="Delete from Google project"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      {vdResult.sampleAudioDataUrl && (
                        <audio controls src={vdResult.sampleAudioDataUrl} className="w-full h-10" />
                      )}
                      <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                        <input
                          type="text"
                          value={vdSampleText}
                          onChange={(e) => setVdSampleText(e.target.value)}
                          placeholder="Enter a custom test line..."
                          className="flex-1 bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleTestDesignedVoiceSample(vdResult.voiceId)}
                          disabled={vdTestingSample}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-bold cursor-pointer shrink-0"
                        >
                          {vdTestingSample ? "Testing..." : "Test Line"}
                        </button>
                      </div>
                      {vdTestAudioUrl && (
                        <audio controls src={vdTestAudioUrl} className="w-full h-10" />
                      )}
                    </div>
                  )}
                </div>

                {/* Saved Custom Voices Card */}
                {savedDesignedVoices.length > 0 && (
                  <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-xl space-y-4">
                    <h4 className="text-base font-bold text-slate-900 dark:text-white">
                      My Designed Voices ({savedDesignedVoices.length} / 200)
                    </h4>
                    <div className="space-y-3">
                      {savedDesignedVoices.map((sv) => (
                        <div
                          key={sv.voiceId}
                          className={`p-4 rounded-2xl border space-y-2.5 ${
                            formData.baseVoice === sv.voiceId
                              ? "bg-blue-600/15 border-blue-500/60"
                              : "bg-slate-50 dark:bg-[#12161e] border-slate-200 dark:border-slate-800"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {sv.displayName}{" "}
                                <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1">
                                  {sv.languageCode}
                                </span>
                              </div>
                              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                                {sv.voiceId}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 flex-wrap">
                              {!sv.sampleAudioDataUrl && (
                                <button
                                  type="button"
                                  onClick={() => handleFetchVoicePreview(sv.voiceId)}
                                  disabled={vdBusyVoiceId === sv.voiceId}
                                  className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                                >
                                  {vdBusyVoiceId === sv.voiceId ? "Loading..." : "Load Preview"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleApplyAndSaveToCurrent(sv.voiceId)}
                                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                              >
                                Apply
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveAsNewCharacter(sv.voiceId, sv.displayName, sv.prompt)
                                }
                                className="px-3 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold cursor-pointer"
                              >
                                +Char
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteDesignedVoiceRemote(sv.voiceId, true)}
                                disabled={vdBusyVoiceId === sv.voiceId}
                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-400 cursor-pointer"
                                title="Delete from Google & local list"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                          {sv.sampleAudioDataUrl && (
                            <audio controls src={sv.sampleAudioDataUrl} className="w-full h-9" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Extended Voice Library Browser */}
                <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-xl space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <ListMusic className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                      Extended Voice Library
                    </h4>
                    <button
                      type="button"
                      onClick={handleListApiVoices}
                      disabled={vdListLoading}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 disabled:opacity-50 text-slate-900 dark:text-slate-100 text-sm font-semibold cursor-pointer"
                    >
                      {vdListLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                      {vdListLoading ? "Fetching..." : "Fetch Library"}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      value={vdLibSearch}
                      onChange={(e) => setVdLibSearch(e.target.value)}
                      placeholder="Search keyword..."
                      className="bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500"
                    />
                    <select
                      value={vdLibGender}
                      onChange={(e) => setVdLibGender(e.target.value)}
                      className="bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
                    >
                      <option value="all">All Genders</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="neutral">Neutral</option>
                    </select>
                    <select
                      value={vdLibPitch}
                      onChange={(e) => setVdLibPitch(e.target.value)}
                      className="bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
                    >
                      <option value="all">All Pitches</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                    <select
                      value={vdLibType}
                      onChange={(e) => setVdLibType(e.target.value)}
                      className="bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
                    >
                      <option value="all">All Types</option>
                      <option value="prompted">Custom (Prompted)</option>
                      <option value="prebuilt">Prebuilt Catalog</option>
                    </select>
                  </div>

                  {vdLibraryVoices.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
                      {vdLibraryVoices.slice(0, 60).map((lv) => (
                        <div
                          key={lv.id}
                          className={`p-3.5 rounded-2xl border space-y-2 ${
                            formData.baseVoice === lv.id
                              ? "bg-blue-600/15 border-blue-500/60"
                              : "bg-slate-50 dark:bg-[#12161e] border-slate-200 dark:border-slate-800"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-white truncate flex items-center gap-2">
                                <span>{lv.displayName}</span>
                                {lv.isCustom && (
                                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                                    Custom
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                {[lv.gender, lv.pitch, lv.accent, lv.languageCode]
                                  .filter(Boolean)
                                  .join(" · ") || lv.id}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleApplyAndSaveToCurrent(lv.id)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                              >
                                Use
                              </button>
                              <button
                                type="button"
                                onClick={() => setVdBaseVoice(lv.id)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                                title="Load as Remix base voice"
                              >
                                Remix
                              </button>
                            </div>
                          </div>
                          {lv.description && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{lv.description}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Paste JSON Dialog */}
      {showPasteModal && (
        <div
          className="fixed inset-0 z-60 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPasteModal(false);
          }}
        >
          <div className="bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-4 text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-slate-900 dark:text-white">Paste Character JSON</h3>
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              value={pastedJsonText}
              onChange={(e) => {
                setPastedJsonText(e.target.value);
                setPasteJsonError(null);
              }}
              rows={8}
              placeholder='{ "persona_id": { "name": "..." } }'
              className={`${inputClass} font-mono text-sm`}
            />
            {pasteJsonError && (
              <p className="text-sm text-rose-600 dark:text-rose-400 font-medium">{pasteJsonError}</p>
            )}
            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowPasteModal(false)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDirectPasteImport}
                className="px-5 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-blue-600 to-indigo-600 text-white cursor-pointer"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Toast */}
      {saveToast && (
        <div className="fixed bottom-6 right-6 z-70 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold shadow-sm dark:shadow-xl flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{saveToast}</span>
        </div>
      )}
    </div>
  );

  if (fullScreen) return shell;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {shell}
    </div>
  );
}
