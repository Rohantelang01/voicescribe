"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Play,
  Pause,
  Download,
  Trash2,
  Split,
  Sliders,
  Sparkles,
  FileText,
  AlertCircle,
  CheckCircle2,
  Clock,
  Layers,
  Wand2,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Mic,
  RotateCcw,
  Plus,
  Edit3,
  Key,
  Merge,
  Loader2,
  Undo2,
  Users,
} from "lucide-react";
import { PersonaConfig, GEMINI_VOICES } from "@/lib/personas";
import { parseMultiSpeakerScript } from "@/lib/multi-speaker";
import { splitScriptIntoSafeParts } from "@/lib/tts-splitter";
import { PipelineVoiceoverPart } from "@/lib/pipeline-store";
import {
  TTSPoolState,
  TTS_MODELS,
  getTTSLimits,
  recordGenerationUsage,
  getRemainingRequests,
} from "@/lib/tts-projects";
import {
  GEMINI_TEXT_MODELS,
  GROQ_TEXT_MODELS,
} from "@/lib/gemini-text-models";
import {
  saveBoxesToStorage,
  loadBoxesFromStorage,
  saveAudioToStorage,
  loadAudioFromStorage,
  deleteAudioFromStorage,
  clearAllTTSDataForPersona,
} from "@/lib/tts-audio-store";
import {
  saveAudioToQueue,
  saveSrtToQueue,
  saveTextToQueue,
  renameAudioInQueue,
  renameSrtInQueue,
} from "@/lib/audio-storage";
import {
  createLinkId,
  generateStructuredName,
  replaceExtension,
  stripFileExtension,
} from "@/lib/file-naming";
import StudioAudioPlayer from "@/components/ui/StudioAudioPlayer";
import InlineRename from "@/components/ui/InlineRename";
import { useFeatureTitles } from "@/lib/feature-titles";

export interface ScriptPartBox {
  id: string;
  partNumber: number;
  title: string;
  text: string;
  wordCount: number;
  charCount: number;
  estimatedSeconds: number;
  status: "idle" | "generating" | "completed" | "error";
  overrideModel?: string;
  overrideProjectId?: string;
  error?: string | null;
  audioResult?: {
    audioDataUrl: string;
    durationSeconds: number;
    sampleRate: number;
    sizeBytes: number;
    model: string;
    displayName?: string;
    filename?: string;
    linkId?: string;
  } | null;
}

interface StudioTabProps {
  poolState: TTSPoolState;
  onUpdatePoolState: (state: TTSPoolState) => void;
  onOpenKeys: () => void;
  persona: PersonaConfig;
  allPersonas: Record<string, PersonaConfig>;
  onSelectPersona: (id: string) => void;
  onOpenPersonaModal: () => void;
  incomingText?: { text: string; linkId?: string; nonce: number } | null;
  onSendToMerger?: (parts: PipelineVoiceoverPart[]) => void;
  onSendToCleaner?: (dataUrl: string, filename: string, linkId?: string) => void;
  onSendToTranscribe?: (dataUrl: string, filename: string, scriptText?: string, linkId?: string) => void;
}

export default function StudioTab({
  poolState,
  onUpdatePoolState,
  onOpenKeys,
  persona,
  allPersonas,
  onSelectPersona,
  onOpenPersonaModal,
  incomingText,
  onSendToMerger,
  onSendToCleaner,
  onSendToTranscribe,
}: StudioTabProps) {
  const [directorPrompt, setDirectorPrompt] = useState(persona.directorPrompt);
  const [showPromptEditor, setShowPromptEditor] = useState(false);

  // Simple Dual Speaker Mode (1 Gemini 3.8 Interactions API call)
  // Normal text -> Main persona voice | `{...}` -> 2nd voice (default: Puck)
  const DUAL_TONE_PRESETS = useMemo(
    () => [
      {
        id: "geoglobe",
        label: "Funny & Witty (GeoGlobe)",
        narratorStyle: "upbeat, witty, playful storyteller with light sarcasm and snappy pacing",
        characterStyle: "funny, exaggerated comedic acting, playful and expressive",
      },
      {
        id: "deadpan",
        label: "Deadpan Comedy",
        narratorStyle: "calm, curious, dry sarcastic tone with crisp timing",
        characterStyle: "completely deadpan, flat comedic delivery, dry humor",
      },
      {
        id: "dramatic",
        label: "Dramatic Story",
        narratorStyle: "engaging, suspenseful documentary storyteller with expressive pacing",
        characterStyle: "bold, slightly theatrical and dramatic character",
      },
      {
        id: "natural",
        label: "Natural (No Style)",
        narratorStyle: "",
        characterStyle: "",
      },
    ],
    []
  );
  const PREBUILT_ID_SET = useMemo(() => new Set(GEMINI_VOICES.map((v) => v.id)), []);
  const personaList = useMemo(() => Object.values(allPersonas), [allPersonas]);
  const [multiSpeakerEnabled, setMultiSpeakerEnabled] = useState(false);
  const [mainPersonaId, setMainPersonaId] = useState<string>(persona.id);
  const [characterVoice, setCharacterVoice] = useState<string>("Puck");
  const [dualToneId, setDualToneId] = useState<string>("geoglobe");
  const activeDualTone =
    DUAL_TONE_PRESETS.find((t) => t.id === dualToneId) || DUAL_TONE_PRESETS[0];
  const [partBoxes, setPartBoxes] = useState<ScriptPartBox[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [targetWordsPerPart, setTargetWordsPerPart] = useState(360);

  const ft = useFeatureTitles();
  // Split Modal
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [rawScriptInput, setRawScriptInput] = useState("");

  // Server hard cap (/api/tts): isse zyada chars par request reject ho jayegi.
  // Ye Gemini ka error nahi, hamare app ka apna safety guard hai.
  const TTS_CHAR_LIMIT = 15000;
  // Char-budget split isi cap ke thoda neeche kat-ta hai (safety margin),
  // taaki har part 15,000 ke nearest full-stop tak bhara ho.
  const TTS_CHAR_SAFE = 14500;

  // Strip ka driver = PART 1 (pehla box) ka effective model (uske dropdown ka override ya global).
  // Box 1 ka model dropdown badlo → strip ki limits auto badlegi. Koi box nahi → global model.
  const driverModelId =
    partBoxes.length > 0
      ? partBoxes[0].overrideModel || poolState.selectedModel
      : poolState.selectedModel;
  const driverLimits = getTTSLimits(driverModelId);
  const sliderMax = Math.max(450, driverLimits.maxWords);

  // Driver model badla → chunk slider uske default par (user wahan se adjust kar sakta hai)
  useEffect(() => {
    setTargetWordsPerPart(getTTSLimits(driverModelId).targetWords);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [driverModelId]);

  // One-click split preview: Part 1 ka text current setting se kitne parts me katega.
  // Slider (words) + 14,500 char-budget — dono me se jo pehle aaye.
  const splitPreviewCount = useMemo(() => {
    const t = partBoxes.length > 0 ? partBoxes[0].text.trim() : "";
    if (!t) return 0;
    return splitScriptIntoSafeParts(t, targetWordsPerPart, Math.round(targetWordsPerPart * 1.15), TTS_CHAR_SAFE).length;
  }, [partBoxes, targetWordsPerPart]);

  const boxLimits = (box: ScriptPartBox) =>
    getTTSLimits(box.overrideModel || poolState.selectedModel);

  const getBoxDisplayName = (box: ScriptPartBox) =>
    box.audioResult?.displayName ||
    stripFileExtension(
      box.audioResult?.filename ||
        `${persona.id}-raw-${String(box.partNumber).padStart(2, "0")}`
    );

  const getBoxFilename = (box: ScriptPartBox) =>
    box.audioResult?.filename || `${getBoxDisplayName(box)}.wav`;

  const handleRenameBoxAudio = async (box: ScriptPartBox, newBaseName: string) => {
    if (!box.audioResult) return;
    const updatedAudio = {
      ...box.audioResult,
      displayName: newBaseName,
      filename: `${newBaseName}.wav`,
    };
    setPartBoxes((prev) =>
      prev.map((b) => (b.id === box.id ? { ...b, audioResult: updatedAudio } : b))
    );
    await saveAudioToStorage(box.id, updatedAudio, persona.id, box.text);
    await renameAudioInQueue(box.id, newBaseName);
  };

  const createEmptyBox = (partNumber: number): ScriptPartBox => ({
    id: `box_${Date.now()}_${partNumber}_${Math.random().toString(36).slice(2, 7)}`,
    partNumber,
    title: `Part ${partNumber}: New script`,
    text: "",
    wordCount: 0,
    charCount: 0,
    estimatedSeconds: 0,
    status: "idle",
    audioResult: null,
  });

  const renumberBoxes = (boxes: ScriptPartBox[]): ScriptPartBox[] =>
    boxes.map((b, i) => ({ ...b, partNumber: i + 1 }));

  // Master Modal & State
  const [isMasterModalOpen, setIsMasterModalOpen] = useState(false);
  const [isMastering, setIsMastering] = useState(false);
  const [masterProgress, setMasterProgress] = useState("");
  const [masterSettings, setMasterSettings] = useState({
    mode: "mastered_mp3" as "mastered_mp3" | "raw_wav",
    bitrate: 192,
    noiseReduction: true,
    toneMatch: true,
    loudnessNormalize: true,
    silenceCut: false,
    generateSrt: true,
    scriptStyle: "roman" as "roman" | "devanagari" | "english",
  });

  const [masterResult, setMasterResult] = useState<{
    audioDataUrl: string;
    durationSeconds: number;
    sizeBytes: number;
    filename: string;
    srtContent?: string | null;
    srtFilename?: string;
    vaultId?: string;
    srtVaultId?: string;
    linkId?: string;
    filtersApplied?: string[];
  } | null>(null);

  // Srt Preview Modal
  const [isSrtModalOpen, setIsSrtModalOpen] = useState(false);
  const [copiedSrt, setCopiedSrt] = useState(false);

  // Playback State
  const [playingBoxId, setPlayingBoxId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Batch Generation State
  const [isBatchGenerating, setIsBatchGenerating] = useState(false);

  // Emotion Enhancer (Text-to-Text LLM) State — default GPT-OSS 120B
  const [emotionModel, setEmotionModel] = useState<string>(() => {
    try {
      if (typeof window !== "undefined") {
        const saved = window.localStorage.getItem("voicescribe.emotionModel.v1");
        if (saved) return saved;
      }
    } catch {
      /* ignore */
    }
    return poolState.defaultTextModel || GROQ_TEXT_MODELS[0].id; // "openai/gpt-oss-120b"
  });
  const [improvingBoxId, setImprovingBoxId] = useState<string | null>(null);
  const [undoEmotionMap, setUndoEmotionMap] = useState<Record<string, string>>({});

  useEffect(() => {
    try {
      window.localStorage.setItem("voicescribe.emotionModel.v1", emotionModel);
    } catch {
      /* ignore */
    }
  }, [emotionModel]);

  // Sync director prompt & default main speaker when persona changes
  useEffect(() => {
    setDirectorPrompt(persona.directorPrompt);
    setMainPersonaId(persona.id);
    setSelectedTemplateId("");
  }, [persona.id, persona.directorPrompt]);

  const selectedMainPersona = allPersonas[mainPersonaId] || persona;
  const narratorVoice = selectedMainPersona.baseVoice;

  // Load drafts on mount or persona change
  useEffect(() => {
    async function initDrafts() {
      const savedBoxes = await loadBoxesFromStorage(persona.id);
      if (savedBoxes && savedBoxes.length > 0) {
        // Hydrate audio from IndexedDB
        const hydrated = await Promise.all(
          savedBoxes.map(async (box) => {
            const cachedAudio = await loadAudioFromStorage(box.id);
            if (cachedAudio) {
              return {
                ...box,
                status: "completed" as const,
                audioResult: {
                  audioDataUrl: cachedAudio.audioDataUrl,
                  durationSeconds: cachedAudio.durationSeconds,
                  sampleRate: cachedAudio.sampleRate,
                  sizeBytes: cachedAudio.sizeBytes,
                  model: cachedAudio.model || poolState.selectedModel,
                  displayName: cachedAudio.displayName,
                  filename: cachedAudio.filename,
                },
              };
            }
            return box;
          })
        );
        setPartBoxes(hydrated);
      } else {
        // Load default template if empty
        const defaultTemplate = persona.templates[0];
        if (defaultTemplate) {
          const parts = splitScriptIntoSafeParts(
            defaultTemplate.text,
            targetWordsPerPart,
            Math.round(targetWordsPerPart * 1.15),
            TTS_CHAR_SAFE
          );
          const initialBoxes: ScriptPartBox[] = parts.map((p) => ({
            id: `box_${Date.now()}_${p.partNumber}`,
            partNumber: p.partNumber,
            title: p.title,
            text: p.text,
            wordCount: p.wordCount,
            charCount: p.charCount,
            estimatedSeconds: p.estimatedSeconds,
            status: "idle",
            audioResult: null,
          }));
          setPartBoxes(initialBoxes);
          saveBoxesToStorage(persona.id, initialBoxes);
        } else {
          // Koi template nahi — by default ek khaali box rakho taaki user
          // turant likhna/paste karna shuru kar sake.
          const fresh = [createEmptyBox(1)];
          setPartBoxes(fresh);
          saveBoxesToStorage(persona.id, fresh);
        }
      }
    }

    initDrafts();
  }, [persona.id]);

  // Sync drafts on change
  useEffect(() => {
    if (partBoxes.length > 0) {
      saveBoxesToStorage(persona.id, partBoxes);
    }
  }, [partBoxes, persona.id]);

  // Keep studio boxes & master result synced if renamed from Asset Vault
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ kind: "audio" | "srt"; id: string; name: string }>).detail;
      if (!detail) return;
      if (detail.kind === "audio") {
        setPartBoxes((prev) =>
          prev.map((b) =>
            b.id === detail.id && b.audioResult
              ? {
                  ...b,
                  audioResult: {
                    ...b.audioResult,
                    displayName: detail.name,
                    filename: `${detail.name}.wav`,
                  },
                }
              : b
          )
        );
        setMasterResult((prev) =>
          prev && prev.vaultId === detail.id
            ? { ...prev, filename: replaceExtension(prev.filename, detail.name, "mp3") }
            : prev
        );
      } else if (detail.kind === "srt") {
        setMasterResult((prev) =>
          prev && prev.srtVaultId === detail.id
            ? { ...prev, srtFilename: `${detail.name}.srt` }
            : prev
        );
      }
    };
    window.addEventListener("vault-item-renamed", handler);
    return () => window.removeEventListener("vault-item-renamed", handler);
  }, []);

  // Clear Studio audio state when items are deleted or cleared in Asset Vault
  useEffect(() => {
    const onAudioDeleted = (ev: Event) => {
      const detail = (ev as CustomEvent<{ all: boolean; id?: string }>).detail;
      if (!detail) return;
      if (detail.all) {
        audioPlayerRef.current?.pause();
        setPlayingBoxId(null);
        setPartBoxes((prev) =>
          prev.map((b) => ({ ...b, status: "idle", audioResult: null }))
        );
        setMasterResult(null);
      } else if (detail.id) {
        const deletedId = detail.id;
        setPlayingBoxId((curr) => {
          if (curr === deletedId) {
            audioPlayerRef.current?.pause();
            return null;
          }
          return curr;
        });
        setPartBoxes((prev) =>
          prev.map((b) =>
            b.id === deletedId ? { ...b, status: "idle", audioResult: null } : b
          )
        );
        setMasterResult((prev) =>
          prev && prev.vaultId === deletedId ? null : prev
        );
      }
    };

    const onSrtDeleted = (ev: Event) => {
      const detail = (ev as CustomEvent<{ all: boolean; id?: string }>).detail;
      if (!detail) return;
      setMasterResult((prev) => {
        if (!prev) return prev;
        if (detail.all || (detail.id && prev.srtVaultId === detail.id)) {
          return {
            ...prev,
            srtContent: null,
            srtFilename: undefined,
            srtVaultId: undefined,
          };
        }
        return prev;
      });
    };

    window.addEventListener("vault-audio-deleted", onAudioDeleted);
    window.addEventListener("vault-srt-deleted", onSrtDeleted);
    return () => {
      window.removeEventListener("vault-audio-deleted", onAudioDeleted);
      window.removeEventListener("vault-srt-deleted", onSrtDeleted);
    };
  }, []);

  // Handle Template Selection
  const handleTemplateSelect = (templateId: string) => {
    const tmpl = persona.templates.find((t) => t.id === templateId);
    if (!tmpl) return;

    setSelectedTemplateId(templateId);
    const parts = splitScriptIntoSafeParts(
      tmpl.text,
      targetWordsPerPart,
      Math.round(targetWordsPerPart * 1.15),
      TTS_CHAR_SAFE
    );

    const newBoxes: ScriptPartBox[] = parts.map((p) => ({
      id: `box_${Date.now()}_${p.partNumber}`,
      partNumber: p.partNumber,
      title: p.title,
      text: p.text,
      wordCount: p.wordCount,
      charCount: p.charCount,
      estimatedSeconds: p.estimatedSeconds,
      status: "idle",
      audioResult: null,
    }));

    setPartBoxes(newBoxes);
    setMasterResult(null);
  };

  // Handle Manual Script Split
  const handleSplitScript = () => {
    if (!rawScriptInput.trim()) return;

    const parts = splitScriptIntoSafeParts(
      rawScriptInput,
      targetWordsPerPart,
      Math.round(targetWordsPerPart * 1.15),
      TTS_CHAR_SAFE
    );

    // Driver (Part 1) ka model override naye boxes par carry — taaki split
    // jis model ke hisab se hua, generate bhi usi se ho (dropdown me dikhega).
    const carryModel = partBoxes.length > 0 ? partBoxes[0].overrideModel : undefined;
    const carryProject = partBoxes.length > 0 ? partBoxes[0].overrideProjectId : undefined;

    const newBoxes: ScriptPartBox[] = parts.map((p) => ({
      id: `box_${Date.now()}_${p.partNumber}`,
      partNumber: p.partNumber,
      title: p.title,
      text: p.text,
      wordCount: p.wordCount,
      charCount: p.charCount,
      estimatedSeconds: p.estimatedSeconds,
      status: "idle",
      audioResult: null,
      ...(carryModel ? { overrideModel: carryModel } : {}),
      ...(carryProject ? { overrideProjectId: carryProject } : {}),
    }));
    setPartBoxes(newBoxes);
    setMasterResult(null);
    setIsSplitModalOpen(false);
    setRawScriptInput("");
  };

  // Naya khaali box jodo (numbering auto)
  const handleAddBox = () => {
    setPartBoxes((prev) => [...prev, createEmptyBox(prev.length + 1)]);
    setMasterResult(null);
  };

  // Ek box ka lamba script usi jagah multiple safe parts me baanto.
  // Purana audio (agar tha) hat jata hai kyunki text badal gaya.
  // 15,000-char server cap cross ho to char-budget mode: har part 14,500 ke
  // nearest full-stop tak bharta hai (word-target ignore hota hai).
  // Normal case me word-target mode (~360 words/part).
  const handleSplitBox = async (boxId: string) => {
    const idx = partBoxes.findIndex((b) => b.id === boxId);
    if (idx === -1) return;
    const box = partBoxes[idx];
    if (!box.text.trim()) return;

    // DONO constraints ek saath — ek click me poora split:
    // word mode = strip slider, aur hamesha 14,500 char-budget cap (server cap safety).
    // Splitter full-stop boundaries par kat-ta hai, jo limit pehle aaye.
    const wordTarget = targetWordsPerPart;
    const wordMax = Math.round(targetWordsPerPart * 1.15);
    const parts = splitScriptIntoSafeParts(box.text, wordTarget, wordMax, TTS_CHAR_SAFE);
    if (parts.length <= 1) {
      alert(
        "Could not split this script: no sentence endings (. ? ! ।) or paragraph breaks found to cut at. Please add full-stops or line breaks first."
      );
      return;
    }

    await deleteAudioFromStorage(boxId);
    // Box ka model/project override naye parts par carry — split jis model
    // ke hisab se hua, generate bhi usi se ho.
    const splitBoxes: ScriptPartBox[] = parts.map((p) => ({
      id: `box_${Date.now()}_${p.partNumber}_${Math.random().toString(36).slice(2, 7)}`,
      partNumber: p.partNumber,
      title: p.title,
      text: p.text,
      wordCount: p.wordCount,
      charCount: p.charCount,
      estimatedSeconds: p.estimatedSeconds,
      status: "idle",
      audioResult: null,
      ...(box.overrideModel ? { overrideModel: box.overrideModel } : {}),
      ...(box.overrideProjectId ? { overrideProjectId: box.overrideProjectId } : {}),
    }));

    const next = [...partBoxes.slice(0, idx), ...splitBoxes, ...partBoxes.slice(idx + 1)];
    setPartBoxes(renumberBoxes(next));
    setMasterResult(null);
  };

  useEffect(() => {
    if (!incomingText?.text) return;
    setPartBoxes((prev) => {
      const words = incomingText.text.trim().split(/\s+/).filter(Boolean).length;
      const chars = incomingText.text.length;
      const est = Math.round(words / 2.2);
      if (prev.length === 1 && !prev[0].text.trim() && !prev[0].audioResult) {
        return [{ ...prev[0], text: incomingText.text, wordCount: words, charCount: chars, estimatedSeconds: est }];
      }
      const nextPartNum = prev.length + 1;
      const newBox: ScriptPartBox = {
        id: `box_${Date.now()}_${nextPartNum}_${Math.random().toString(36).slice(2, 7)}`,
        partNumber: nextPartNum,
        title: `Part ${nextPartNum}: Loaded text`,
        text: incomingText.text,
        wordCount: words,
        charCount: chars,
        estimatedSeconds: est,
        status: "idle",
        audioResult: null,
      };
      return [...prev, newBox];
    });
  }, [incomingText?.nonce]);

  // Generate Audio for Single Box
  const handleGenerateBox = async (boxId: string) => {
    const box = partBoxes.find((b) => b.id === boxId);
    if (!box || !box.text.trim()) return;

    // Server hard cap: 15,000 chars se upar request pakki fail hogi.
    // Cryptic error ke bajay seedha split offer karo.
    const charLen = box.text.trim().length;
    if (charLen > TTS_CHAR_LIMIT) {
      const ok = confirm(
        `This box has ${charLen.toLocaleString("en-IN")} characters, but the server accepts max 15,000 per request — Generate would fail.\n\nOK = split this box into safe parts first (recommended).\nCancel = stay as-is.`
      );
      if (ok) await handleSplitBox(box.id);
      return;
    }

    const targetProjectId = box.overrideProjectId || poolState.activeProjectId;
    const activeProject =
      poolState.projects.find((p) => p.id === targetProjectId) || poolState.projects[0];

    const modelToUse = box.overrideModel || poolState.selectedModel;
    const isGroqTts = modelToUse.startsWith("canopylabs/orpheus");

    if (isGroqTts) {
      if (!poolState.groqApiKey?.trim()) {
        alert("Please enter your Groq API key in API Settings to use Groq Orpheus TTS!");
        onOpenKeys();
        return;
      }
    } else if (!activeProject || !activeProject.apiKey.trim()) {
      alert("Please enter a Google Cloud Gemini API key in API Settings first!");
      onOpenKeys();
      return;
    }

    if (multiSpeakerEnabled && !modelToUse.startsWith("gemini-3.8")) {
      alert(
        "Dual Speaker Mode only works with Gemini 3.8 Flash TTS or Gemini 3.8 Flash-Lite TTS."
      );
      return;
    }

    if (multiSpeakerEnabled && !PREBUILT_ID_SET.has(narratorVoice)) {
      alert(
        `${selectedMainPersona.name} uses a custom voice (${narratorVoice}). Gemini single-call Dual Speaker only supports prebuilt voices (like Arya/Kore, Gyan/Orus, Leo/Puck).`
      );
      return;
    }

    const parsedMulti = multiSpeakerEnabled ? parseMultiSpeakerScript(box.text) : null;
    if (multiSpeakerEnabled && parsedMulti?.unclosedBrace) {
      alert("Script mein `{` aur `}` braces match nahi kar rahe. Please close every `{` with `}`.");
      return;
    }

    const apiKey = activeProject?.apiKey?.trim() || "";

    setPartBoxes((prev) =>
      prev.map((b) => (b.id === boxId ? { ...b, status: "generating", error: null } : b))
    );

    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: box.text,
          voiceName: persona.baseVoice,
          gender: persona.gender,
          model: modelToUse,
          apiKey,
          groqApiKey: poolState.groqApiKey || "",
          directorPrompt,
          ...(multiSpeakerEnabled && parsedMulti
            ? {
                multiSpeaker: {
                  enabled: true,
                  narratorVoice,
                  characterVoice,
                  narratorStyle: activeDualTone.narratorStyle,
                  characterStyle: activeDualTone.characterStyle,
                  turns: parsedMulti.turns,
                },
              }
            : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate voiceover");
      }

      const linkId = createLinkId();
      const rawBaseName = generateStructuredName({ stage: "raw", persona });
      const rawFilename = `${rawBaseName}.wav`;
      const txtBaseName = generateStructuredName({ stage: "txt", persona });

      const audioResult = {
        audioDataUrl: data.audioDataUrl,
        durationSeconds: data.durationSeconds,
        sampleRate: data.sampleRate,
        sizeBytes: data.sizeBytes,
        model: data.model,
        displayName: rawBaseName,
        filename: rawFilename,
        linkId,
      };

      await saveAudioToStorage(box.id, audioResult, persona.id, box.text);

      const updatedPool = recordGenerationUsage(
        poolState,
        activeProject.id,
        modelToUse,
        data.usageMetadata?.totalTokenCount || 0,
        data.durationSeconds || 0
      );
      onUpdatePoolState(updatedPool);

      setPartBoxes((prev) =>
        prev.map((b) =>
          b.id === boxId ? { ...b, status: "completed", audioResult } : b
        )
      );

      try {
        await saveAudioToQueue({
          id: boxId,
          name: rawBaseName,
          sourceTab: "studio",
          durationSeconds: audioResult.durationSeconds,
          sizeBytes: audioResult.sizeBytes,
          dataUrl: audioResult.audioDataUrl,
          format: "wav",
          linkId,
        });
        await saveTextToQueue({
          id: `txt_${boxId}`,
          name: txtBaseName,
          sourceTab: "studio",
          textContent: box.text,
          filename: `${txtBaseName}.txt`,
          linkId,
        });
      } catch (err) {
        console.warn("Failed to save box audio/text to vault:", err);
      }
    } catch (err: any) {
      setPartBoxes((prev) =>
        prev.map((b) =>
          b.id === boxId ? { ...b, status: "error", error: err.message } : b
        )
      );
    }
  };

  // Improve Emotion for Single Box (Gemini 3.8 Emphasis + <...> Vocal Tags)
  const handleImproveEmotionBox = async (boxId: string) => {
    const box = partBoxes.find((b) => b.id === boxId);
    if (!box || !box.text.trim() || improvingBoxId) return;

    const isGroqModel = GROQ_TEXT_MODELS.some((m) => m.id === emotionModel);
    const targetProjectId = box.overrideProjectId || poolState.activeProjectId;
    const activeProj =
      poolState.projects.find((p) => p.id === targetProjectId) || poolState.projects[0];

    if (isGroqModel && !poolState.groqApiKey?.trim()) {
      alert("Please enter your Groq API key in API Settings to use Groq models for Improve Emotion!");
      onOpenKeys();
      return;
    }
    if (!isGroqModel && !activeProj?.apiKey?.trim()) {
      alert("Please enter a Gemini API key in API Settings to use Gemini/Gemma for Improve Emotion!");
      onOpenKeys();
      return;
    }

    setImprovingBoxId(boxId);
    setPartBoxes((prev) =>
      prev.map((b) => (b.id === boxId ? { ...b, error: null } : b))
    );

    try {
      const res = await fetch("/api/improve-emotion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: box.text,
          model: emotionModel,
          groqApiKey: poolState.groqApiKey || "",
          geminiApiKey: activeProj?.apiKey || "",
          persona: {
            name: persona.name,
            title: persona.title,
            domain: persona.domain,
            gender: persona.gender,
            perceivedAge: persona.perceivedAge,
            pacingNote: persona.pacingNote,
            directorPrompt,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to improve emotion");
      }

      const improvedText = String(data.improvedText || "").trim();
      if (!improvedText) throw new Error("Empty response from emotion enhancer");

      setUndoEmotionMap((prev) => ({ ...prev, [boxId]: box.text }));

      const words = improvedText.trim().split(/\s+/).filter(Boolean).length;
      setPartBoxes((prev) =>
        prev.map((b) =>
          b.id === boxId
            ? {
                ...b,
                text: improvedText,
                wordCount: words,
                charCount: improvedText.length,
                estimatedSeconds: Math.round(words / 2.2),
              }
            : b
        )
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to improve emotion";
      setPartBoxes((prev) =>
        prev.map((b) => (b.id === boxId ? { ...b, error: msg } : b))
      );
    } finally {
      setImprovingBoxId(null);
    }
  };

  const handleUndoEmotionBox = (boxId: string) => {
    const prevText = undoEmotionMap[boxId];
    if (prevText === undefined) return;
    const words = prevText.trim().split(/\s+/).filter(Boolean).length;
    setPartBoxes((prev) =>
      prev.map((b) =>
        b.id === boxId
          ? {
              ...b,
              text: prevText,
              wordCount: words,
              charCount: prevText.length,
              estimatedSeconds: Math.round(words / 2.2),
            }
          : b
      )
    );
    setUndoEmotionMap((prev) => {
      const copy = { ...prev };
      delete copy[boxId];
      return copy;
    });
  };

  // Batch Generate
  const handleBatchGenerate = async () => {
    if (isBatchGenerating) return;
    setIsBatchGenerating(true);

    const pending = partBoxes.filter((b) => !b.audioResult?.audioDataUrl);
    for (const box of pending) {
      await handleGenerateBox(box.id);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    setIsBatchGenerating(false);
  };

  // Playback control
  const togglePlayBox = (boxId: string, audioUrl?: string) => {
    if (!audioUrl) return;

    if (playingBoxId === boxId) {
      audioPlayerRef.current?.pause();
      setPlayingBoxId(null);
    } else {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.src = audioUrl;
        audioPlayerRef.current.play();
        setPlayingBoxId(boxId);
      }
    }
  };

  // Delete Box (aakhiri box delete par ek khaali box wapas — default single box)
  const handleDeleteBox = async (boxId: string) => {
    await deleteAudioFromStorage(boxId);
    setPartBoxes((prev) => {
      const next = prev.filter((b) => b.id !== boxId);
      return next.length > 0 ? renumberBoxes(next) : [createEmptyBox(1)];
    });
  };

  // Reset Studio (default single empty box par wapas)
  const handleResetStudio = async () => {
    if (confirm("Reset studio? This will clear all boxes and audio for this persona.")) {
      const boxIds = partBoxes.map((b) => b.id);
      await clearAllTTSDataForPersona(persona.id, boxIds);
      const fresh = [createEmptyBox(1)];
      setPartBoxes(fresh);
      saveBoxesToStorage(persona.id, fresh);
      setMasterResult(null);
    }
  };

  // Mastering & Concat Audio
  const handleMasterAudio = async () => {
    const readyBoxes = partBoxes.filter((b) => !!b.audioResult?.audioDataUrl);
    if (readyBoxes.length === 0) {
      alert("No generated audio chunks to master!");
      return;
    }

    setIsMastering(true);
    setMasterProgress("1/3: Reading sequential audio chunks...");

    try {
      const partsPayload = readyBoxes.map((b) => ({
        partNumber: b.partNumber,
        title: b.title,
        text: b.text,
        audioDataUrl: b.audioResult!.audioDataUrl,
        durationSeconds: b.audioResult!.durationSeconds,
      }));

      setMasterProgress("2/3: Applying FFmpeg noise reduction & loudness normalizer...");

      const payload = {
        parts: partsPayload,
        options: {
          mode: masterSettings.mode,
          silenceCut: masterSettings.silenceCut,
          noiseReduction: masterSettings.noiseReduction,
          toneMatch: masterSettings.toneMatch,
          loudnessNormalize: masterSettings.loudnessNormalize,
          bitrate: masterSettings.bitrate,
          generateSrt: masterSettings.generateSrt,
          scriptStyle: masterSettings.scriptStyle,
          groqApiKey: poolState.groqApiKey,
        },
        personaName: persona.name,
      };

      const res = await fetch("/api/master", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Mastering failed");
      }

      const masterStage = masterSettings.mode === "raw_wav" ? "raw" : "clean";
      const masterBaseName = generateStructuredName({ stage: masterStage, persona });
      const masterExt = masterSettings.mode === "raw_wav" ? "wav" : "mp3";
      const masterFilename = `${masterBaseName}.${masterExt}`;
      const masterVaultId = `audio_master_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const masterLinkId =
        readyBoxes.length === 1 && readyBoxes[0].audioResult?.linkId
          ? readyBoxes[0].audioResult.linkId
          : createLinkId();

      const srtBaseName = data.srtContent
        ? generateStructuredName({ stage: "srtraw", persona })
        : undefined;
      const srtFilename = srtBaseName ? `${srtBaseName}.srt` : undefined;
      const srtVaultId = srtBaseName
        ? `srt_master_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
        : undefined;

      setMasterProgress("3/3: Mastered audio complete!");
      setMasterResult({
        audioDataUrl: data.audioDataUrl,
        durationSeconds: data.durationSeconds,
        sizeBytes: data.sizeBytes,
        filename: masterFilename,
        srtContent: data.srtContent,
        srtFilename,
        vaultId: masterVaultId,
        srtVaultId,
        linkId: masterLinkId,
        filtersApplied: data.filtersApplied,
      });

      // Automatically store Master audio, optional SRT, and combined text in Asset Vault (linked by linkId)
      try {
        await saveAudioToQueue({
          id: masterVaultId,
          name: masterBaseName,
          sourceTab: "studio",
          durationSeconds: data.durationSeconds,
          sizeBytes: data.sizeBytes,
          dataUrl: data.audioDataUrl,
          format: masterExt,
          linkId: masterLinkId,
        });
        if (readyBoxes.length > 1) {
          const combinedText = readyBoxes.map((b) => b.text).join("\n\n").trim();
          if (combinedText) {
            const txtBaseName = generateStructuredName({ stage: "txt", persona });
            await saveTextToQueue({
              id: `txt_master_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: txtBaseName,
              sourceTab: "studio",
              textContent: combinedText,
              filename: `${txtBaseName}.txt`,
              linkId: masterLinkId,
            });
          }
        }
        if (data.srtContent && srtBaseName && srtVaultId) {
          await saveSrtToQueue({
            id: srtVaultId,
            name: srtBaseName,
            sourceTab: "studio",
            srtContent: data.srtContent,
            durationSeconds: data.durationSeconds,
            filename: srtFilename,
            linkId: masterLinkId,
          });
        }
      } catch (vaultErr) {
        console.warn("Failed to save master result to vault:", vaultErr);
      }

      setIsMasterModalOpen(false);
    } catch (err: any) {
      alert(`Mastering Error: ${err.message}`);
    } finally {
      setIsMastering(false);
      setMasterProgress("");
    }
  };

  const totalWords = partBoxes.reduce((acc, b) => acc + b.wordCount, 0);
  const totalDurationEstimate = Math.round(totalWords / 2.2);
  const completedCount = partBoxes.filter((b) => !!b.audioResult?.audioDataUrl).length;

  const activeProject =
    poolState.projects.find((p) => p.id === poolState.activeProjectId) || poolState.projects[0];
  const remainingQuota = activeProject
    ? getRemainingRequests(activeProject, poolState.selectedModel, 10)
    : 0;

  const activeModelDailyLimit =
    TTS_MODELS.find((m) => m.id === poolState.selectedModel)?.dailyLimit || 10;
  const currentRemQuota = activeProject
    ? getRemainingRequests(activeProject, poolState.selectedModel, activeModelDailyLimit)
    : remainingQuota;

  return (
    <div className="space-y-5">
      <audio
        ref={audioPlayerRef}
        onEnded={() => setPlayingBoxId(null)}
        className="hidden"
      />

      {/* Unified Studio Header Card (LearningWay Dark-Slate Style) */}
      <section className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-sm dark:shadow-xl space-y-5 text-slate-900 dark:text-slate-100">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          {/* Left: Character Identity + Quick Switch */}
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onOpenPersonaModal}
              className="relative w-16 h-16 rounded-full overflow-hidden border-2 border-blue-500/80 shadow-lg shrink-0 flex items-center justify-center bg-gradient-to-br from-blue-600 to-indigo-600 hover:scale-105 transition-transform cursor-pointer"
              title="Open Settings & Characters"
            >
              {persona.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={persona.avatarUrl}
                  alt={persona.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-3xl">{persona.avatarEmoji || "🎙️"}</span>
              )}
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={persona.id}
                  onChange={(e) => onSelectPersona(e.target.value)}
                  className="bg-transparent text-xl font-bold tracking-tight text-slate-900 dark:text-white outline-none cursor-pointer hover:text-blue-300 transition-colors max-w-[260px] truncate"
                  title="Switch character"
                >
                  {Object.values(allPersonas).map((p) => (
                    <option key={p.id} value={p.id} className="bg-white dark:bg-[#181e28] text-slate-900 dark:text-white">
                      {p.name}
                    </option>
                  ))}
                </select>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                  {persona.baseVoice}
                </span>
                <button
                  type="button"
                  onClick={onOpenPersonaModal}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                  title="Edit character in Settings"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 line-clamp-1 max-w-xl">
                {persona.pacingNote}
              </p>
            </div>
          </div>

          {/* Right: Core Model & Key Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:flex items-end gap-3 shrink-0">
            <div className="min-w-[190px]">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                TTS Model
              </label>
              <select
                value={poolState.selectedModel}
                onChange={(e) =>
                  onUpdatePoolState({
                    ...poolState,
                    selectedModel: e.target.value as TTSPoolState["selectedModel"],
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-sm font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 cursor-pointer"
              >
                {TTS_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[200px]">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                API Key ({currentRemQuota}/{activeModelDailyLimit} left)
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={poolState.activeProjectId}
                  onChange={(e) =>
                    onUpdatePoolState({ ...poolState, activeProjectId: e.target.value })
                  }
                  className="min-w-0 flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-sm font-medium text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 cursor-pointer"
                >
                  {poolState.projects.map((proj) => {
                    const rem = getRemainingRequests(proj, poolState.selectedModel, activeModelDailyLimit);
                    return (
                      <option key={proj.id} value={proj.id}>
                        {proj.name} ({rem} left)
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={onOpenKeys}
                  className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-amber-600 dark:text-amber-400 shrink-0 cursor-pointer"
                  title="Manage API Keys & Default Models"
                >
                  <Key className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Secondary Toolbar (Foldable Controls — Zero Clutter) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPromptEditor((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                showPromptEditor
                  ? "bg-blue-600/20 border-blue-500/50 text-blue-200"
                  : "bg-slate-50 dark:bg-[#12161e] hover:bg-slate-100 dark:hover:bg-[#222937] border-slate-300/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300"
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Director Prompt</span>
              {showPromptEditor ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMultiSpeakerEnabled((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                multiSpeakerEnabled
                  ? "bg-purple-600/25 border-purple-500/60 text-purple-700 dark:text-purple-200"
                  : "bg-slate-50 dark:bg-[#12161e] hover:bg-slate-100 dark:hover:bg-[#222937] border-slate-300/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Dual Speaker: {multiSpeakerEnabled ? "ON" : "OFF"}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsSplitModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#12161e] hover:bg-slate-100 dark:hover:bg-[#222937] border border-slate-300/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
            >
              <Split className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Paste &amp; Split</span>
            </button>

            {persona.templates && persona.templates.length > 0 && (
              <select
                value={selectedTemplateId}
                onChange={(e) => handleTemplateSelect(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="" disabled>
                  Sample Script...
                </option>
                {persona.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <Wand2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <select
              value={emotionModel}
              onChange={(e) => setEmotionModel(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-xs font-medium text-slate-700 dark:text-slate-300 outline-none focus:border-blue-500 max-w-[210px] cursor-pointer"
              title="Text model used by Improve Emotion"
            >
              <optgroup label="Groq Free Tier">
                {GROQ_TEXT_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Gemini Free Tier">
                {GEMINI_TEXT_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
        </div>

        {/* Folded Director Prompt Editor */}
        {showPromptEditor && (
          <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2.5">
            <textarea
              value={directorPrompt}
              onChange={(e) => setDirectorPrompt(e.target.value)}
              rows={4}
              placeholder="Tone, emotion, pacing, and pause instructions..."
              className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 text-sm leading-relaxed outline-none focus:border-blue-500"
            />
            <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Steers acting emotion, cadence, and pauses.</span>
              <button
                type="button"
                onClick={() => setDirectorPrompt(persona.directorPrompt)}
                className="text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
              >
                Reset to {persona.name} default
              </button>
            </div>
          </div>
        )}

        {/* Folded Dual Speaker Panel */}
        {multiSpeakerEnabled && (
          <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Main Voice (normal text)
                </label>
                <select
                  value={mainPersonaId}
                  onChange={(e) => setMainPersonaId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-purple-500"
                >
                  {personaList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.baseVoice})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  2nd Voice ({"{curly braces}"})
                </label>
                <select
                  value={characterVoice}
                  onChange={(e) => setCharacterVoice(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-purple-500"
                >
                  {GEMINI_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.gender})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                  Acting Tone
                </label>
                <select
                  value={dualToneId}
                  onChange={(e) => setDualToneId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-purple-500"
                >
                  {DUAL_TONE_PRESETS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
              <div>
                Example:{" "}
                <code className="px-2 py-0.5 rounded bg-slate-50 dark:bg-[#12161e] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200">
                  Narrator line. &#123;Second speaker line!&#125; &lt;short pause&gt; Next line.
                </code>
              </div>
              {!PREBUILT_ID_SET.has(narratorVoice) && (
                <p className="text-rose-600 dark:text-rose-400 font-medium">
                  Note: {selectedMainPersona.name} uses a custom voice ID ({narratorVoice}). Single-call Dual Speaker requires a prebuilt voice.
                </p>
              )}
              {PREBUILT_ID_SET.has(narratorVoice) && narratorVoice === characterVoice && (
                <p className="text-amber-600 dark:text-amber-400 font-medium">
                  Tip: Both voices are set to {characterVoice}. Pick a different 2nd voice for contrast.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Telemetry & Primary Action Bar */}
      <section className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-2xl px-5 py-3.5 shadow-lg flex flex-wrap items-center justify-between gap-4 text-slate-800 dark:text-slate-200">
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span className="text-slate-500 dark:text-slate-400">Parts:</span>
            <strong className="text-slate-900 dark:text-white">{partBoxes.length}</strong>
          </div>
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span className="text-slate-500 dark:text-slate-400">Words:</span>
            <strong className="text-slate-900 dark:text-white">{totalWords}</strong>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-slate-500 dark:text-slate-400">Est:</span>
            <strong className="text-slate-900 dark:text-white">
              ~{Math.max(1, Math.round(totalDurationEstimate / 60))}m ({totalDurationEstimate}s)
            </strong>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-slate-500 dark:text-slate-400">Ready:</span>
            <strong className="text-emerald-600 dark:text-emerald-400">
              {completedCount}/{partBoxes.length}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {partBoxes.length > 0 && (
            <button
              type="button"
              onClick={handleResetStudio}
              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              title="Reset studio (clear all boxes & audio)"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleAddBox}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Add Box
          </button>

          <button
            type="button"
            onClick={handleBatchGenerate}
            disabled={isBatchGenerating || partBoxes.length === 0}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow-md cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {isBatchGenerating ? "Generating..." : "Generate All"}
          </button>

          <button
            type="button"
            onClick={() => setIsMasterModalOpen(true)}
            disabled={completedCount === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 disabled:opacity-40 text-white text-xs font-bold shadow-md cursor-pointer"
          >
            <Wand2 className="w-4 h-4" />
            Master
          </button>

          {completedCount >= 2 && onSendToMerger && (
            <button
              type="button"
              onClick={() => {
                const ready: PipelineVoiceoverPart[] = partBoxes
                  .filter((b) => !!b.audioResult?.audioDataUrl)
                  .map((b) => ({
                    id: b.id,
                    partNumber: b.partNumber,
                    title: getBoxDisplayName(b),
                    dataUrl: b.audioResult!.audioDataUrl,
                    durationSeconds: b.audioResult!.durationSeconds,
                    text: b.text,
                    linkId: b.audioResult?.linkId,
                  }));
                onSendToMerger(ready);
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white text-xs font-bold shadow-md cursor-pointer"
            >
              <Merge className="w-4 h-4" />
              Merge {completedCount} →
            </button>
          )}

          {completedCount === 1 && onSendToCleaner && (
            <button
              type="button"
              onClick={() => {
                const single = partBoxes.find((b) => !!b.audioResult?.audioDataUrl);
                if (single?.audioResult) {
                  onSendToCleaner(
                    single.audioResult.audioDataUrl,
                    getBoxFilename(single),
                    single.audioResult.linkId
                  );
                }
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white text-xs font-bold shadow-md cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              Clean Audio →
            </button>
          )}
        </div>
      </section>

      {/* Master Audio Result Card */}
      {masterResult && (
        <section className="bg-white dark:bg-[#181e28] border border-emerald-500/40 rounded-3xl p-6 shadow-sm dark:shadow-xl space-y-4 text-slate-900 dark:text-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">Master Voiceover Ready</h4>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                    {Math.round(masterResult.durationSeconds)}s &bull;{" "}
                    {(masterResult.sizeBytes / 1024 / 1024).toFixed(2)} MB
                  </span>
                </div>
                <div className="mt-1">
                  <InlineRename
                    value={stripFileExtension(masterResult.filename)}
                    extension={masterResult.filename.endsWith(".wav") ? ".wav" : ".mp3"}
                    size="sm"
                    onRename={async (newName) => {
                      const nextFilename = replaceExtension(masterResult.filename, newName, "mp3");
                      setMasterResult((prev) =>
                        prev ? { ...prev, filename: nextFilename } : prev
                      );
                      if (masterResult.vaultId) {
                        await renameAudioInQueue(masterResult.vaultId, newName);
                      }
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={masterResult.audioDataUrl}
                download={masterResult.filename}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-bold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download
              </a>
              {masterResult.srtContent && (
                <button
                  type="button"
                  onClick={() => setIsSrtModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-bold cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  View .SRT
                </button>
              )}
              {onSendToCleaner && (
                <button
                  type="button"
                  onClick={() =>
                    onSendToCleaner(
                      masterResult.audioDataUrl,
                      masterResult.filename,
                      masterResult.linkId
                    )
                  }
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-bold cursor-pointer"
                >
                  Send to {ft.cleaner} →
                </button>
              )}
              {onSendToTranscribe && (
                <button
                  type="button"
                  onClick={() =>
                    onSendToTranscribe(
                      masterResult.audioDataUrl,
                      masterResult.filename,
                      partBoxes.map((b) => b.text).join("\n\n"),
                      masterResult.linkId
                    )
                  }
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold cursor-pointer"
                >
                  Skip to {ft.transcribe} →
                </button>
              )}
            </div>
          </div>

          <StudioAudioPlayer
            src={masterResult.audioDataUrl}
            title={masterResult.filename}
            downloadFilename={masterResult.filename}
          />

          {masterResult.filtersApplied && masterResult.filtersApplied.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {masterResult.filtersApplied.map((f, i) => (
                <span
                  key={i}
                  className="text-xs px-2.5 py-0.5 rounded-lg bg-slate-50 dark:bg-[#12161e] text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
                >
                  ✓ {f}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Compact Chunk Size Strip (sits cleanly above the 2-column grid) */}
      <div className="px-4 py-3 rounded-2xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
          <Split className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>Words / Part:</span>
          <span className="text-blue-600 dark:text-blue-400 font-extrabold">
            {targetWordsPerPart} (~{Math.round(targetWordsPerPart / 2.5)}s)
          </span>
        </div>
        <input
          type="range"
          min={180}
          max={sliderMax}
          step={10}
          value={Math.min(targetWordsPerPart, sliderMax)}
          onChange={(e) => setTargetWordsPerPart(parseInt(e.target.value, 10))}
          className="flex-1 min-w-[140px] accent-blue-500"
        />
        <button
          type="button"
          onClick={() => {
            if (partBoxes.length > 0) handleSplitBox(partBoxes[0].id);
          }}
          disabled={splitPreviewCount <= 1}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 disabled:opacity-40 text-purple-700 dark:text-purple-200 text-xs font-bold cursor-pointer shrink-0"
        >
          <Split className="w-3.5 h-3.5" />
          {splitPreviewCount > 1 ? `Split → ${splitPreviewCount} Parts` : "Split"}
        </button>
      </div>

      {/* Script Part Boxes — 2-column responsive grid on desktop */}
      <div className="space-y-4">
        <div
          className={
            partBoxes.length > 1
              ? "grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch"
              : "space-y-4"
          }
        >
        {partBoxes.map((box) => {
          const hasAudio = !!box.audioResult?.audioDataUrl;
          const isPlayingThis = playingBoxId === box.id;
          const currentBoxModel = box.overrideModel || poolState.selectedModel;
          const currentBoxProjId = box.overrideProjectId || poolState.activeProjectId;
          const bl = getTTSLimits(currentBoxModel);
          const boxLimit =
            TTS_MODELS.find((m) => m.id === currentBoxModel)?.dailyLimit || 10;

          return (
            <article
              key={box.id}
              className={`min-w-0 flex flex-col rounded-3xl p-5 border shadow-sm dark:shadow-xl transition-all text-slate-900 dark:text-slate-100 ${
                hasAudio
                  ? "bg-white dark:bg-[#181e28] border-emerald-500/40"
                  : "bg-white dark:bg-[#181e28] border-slate-200 dark:border-slate-800"
              }`}
            >
              {/* Fixed 2-Row Card Header (perfect alignment across 2-column grid) */}
              <div className="space-y-3 pb-3.5 border-b border-slate-200/80 dark:border-slate-800/80">
                {/* Row 1: Badge + Truncated Title + Stats + Delete */}
                <div className="flex items-center justify-between gap-2.5 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                        hasAudio
                          ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                          : "bg-blue-500/20 text-blue-700 dark:text-blue-300"
                      }`}
                    >
                      {box.partNumber}
                    </span>
                    <span
                      className="text-sm font-bold text-slate-900 dark:text-white truncate min-w-0"
                      title={box.title}
                    >
                      {box.title}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {multiSpeakerEnabled &&
                      (() => {
                        const p = parseMultiSpeakerScript(box.text);
                        return (
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                              p.unclosedBrace
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30"
                                : p.hasSecondSpeaker
                                ? "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700"
                            }`}
                          >
                            {p.unclosedBrace
                              ? "Unclosed { }"
                              : p.hasSecondSpeaker
                              ? `${p.mainTurnCount}M · ${p.secondTurnCount}S`
                              : "Main only"}
                          </span>
                        );
                      })()}
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {box.wordCount}w &bull; ~{box.estimatedSeconds}s
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteBox(box.id)}
                      className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                      title="Delete part"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Row 2: Fixed Toolbar (Model / Key / Actions) */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <select
                      value={currentBoxModel}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPartBoxes((prev) =>
                          prev.map((b) => (b.id === box.id ? { ...b, overrideModel: val } : b))
                        );
                      }}
                      className="text-xs px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 outline-none cursor-pointer max-w-[140px]"
                      title="TTS model for this part"
                    >
                      {TTS_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name.replace("Gemini ", "")}
                        </option>
                      ))}
                    </select>

                    <select
                      value={currentBoxProjId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPartBoxes((prev) =>
                          prev.map((b) =>
                            b.id === box.id ? { ...b, overrideProjectId: val } : b
                          )
                        );
                      }}
                      className="text-xs px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 outline-none cursor-pointer max-w-[165px]"
                      title="API key for this part"
                    >
                      {poolState.projects.map((p) => {
                        const rem = getRemainingRequests(p, currentBoxModel, boxLimit);
                        return (
                          <option key={p.id} value={p.id}>
                            {p.name} ({rem}/{boxLimit})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleImproveEmotionBox(box.id)}
                      disabled={improvingBoxId === box.id || !box.text.trim()}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 disabled:opacity-40 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer"
                      title="Enhance script with expressive vocal tags"
                    >
                      {improvingBoxId === box.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" />
                      )}
                      <span>{improvingBoxId === box.id ? "..." : "Emotion"}</span>
                    </button>

                    {undoEmotionMap[box.id] !== undefined && (
                      <button
                        type="button"
                        onClick={() => handleUndoEmotionBox(box.id)}
                        className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                        title="Undo Emotion edit"
                      >
                        <Undo2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {hasAudio && (
                      <button
                        type="button"
                        onClick={() => togglePlayBox(box.id, box.audioResult?.audioDataUrl)}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-bold cursor-pointer"
                      >
                        {isPlayingThis ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {isPlayingThis ? "Pause" : "Play"}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleGenerateBox(box.id)}
                      disabled={box.status === "generating"}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        hasAudio
                          ? "bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                          : "bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-md"
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                      {box.status === "generating"
                        ? "..."
                        : hasAudio
                        ? "Re-Gen"
                        : "Generate"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Script Textarea */}
              <div className="pt-4">
                <textarea
                  value={box.text}
                  onChange={(e) => {
                    const newText = e.target.value;
                    const words = newText.trim().split(/\s+/).filter(Boolean).length;
                    setPartBoxes((prev) =>
                      prev.map((b) =>
                        b.id === box.id
                          ? {
                              ...b,
                              text: newText,
                              wordCount: words,
                              charCount: newText.length,
                              estimatedSeconds: Math.round(words / 2.2),
                            }
                          : b
                      )
                    );
                  }}
                  rows={5}
                  placeholder="Write or paste your script here..."
                  className="w-full bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-2xl p-4 text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 leading-relaxed resize-y"
                />
              </div>

              {/* Safe Limit Warning */}
              {box.wordCount > bl.maxWords && (
                <div className="mt-3 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Over recommended limit for {bl.modelName}: <strong>{box.wordCount} words</strong> (safe ~{bl.maxWords}).
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSplitBox(box.id)}
                    className="flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer shrink-0"
                  >
                    <Split className="w-3.5 h-3.5" />
                    Split Parts
                  </button>
                </div>
              )}

              {/* Hard Server Cap Warning */}
              {box.charCount > TTS_CHAR_LIMIT && (
                <div className="mt-3 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-800 dark:text-rose-200 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>{box.charCount.toLocaleString("en-US")} chars</strong> exceeds the 15,000-character server limit. Split before generating.
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSplitBox(box.id)}
                    className="flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer shrink-0"
                  >
                    <Split className="w-3.5 h-3.5" />
                    Split Now
                  </button>
                </div>
              )}

              {/* Audio Output Footer */}
              {hasAudio && box.audioResult && (
                <div className="mt-4 pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      <InlineRename
                        value={getBoxDisplayName(box)}
                        extension=".wav"
                        size="xs"
                        onRename={(newName) => handleRenameBoxAudio(box, newName)}
                      />
                    </div>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {Math.round(box.audioResult.durationSeconds)}s &bull;{" "}
                      <span className="font-mono text-slate-500 dark:text-slate-400">{box.audioResult.model}</span>
                    </span>
                  </div>
                  <StudioAudioPlayer
                    src={box.audioResult.audioDataUrl}
                    title={getBoxDisplayName(box)}
                    downloadFilename={getBoxFilename(box)}
                  />
                </div>
              )}

              {box.error && (
                <div className="mt-3 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{box.error}</span>
                </div>
              )}
            </article>
          );
        })}
        </div>

        <button
          type="button"
          onClick={handleAddBox}
          className="w-full py-3.5 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-[#181e28]/60 hover:bg-white dark:hover:bg-[#181e28] hover:border-blue-500/60 text-slate-500 dark:text-slate-400 hover:text-blue-300 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Script Part
        </button>

        {/* Next Step Bar (only shown when audio is ready) */}
        {completedCount > 0 && (
          <div className="bg-white dark:bg-[#181e28] border border-emerald-500/30 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-slate-900 dark:text-slate-100 shadow-lg">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  {completedCount === 1
                    ? "Voiceover ready"
                    : `${completedCount} voiceover parts ready`}
                </h4>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {completedCount === 1
                    ? `Send straight to ${ft.cleaner} or skip to ${ft.transcribe}.`
                    : `Combine all parts cleanly inside ${ft.merger}.`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {completedCount === 1 && onSendToCleaner && (
                <button
                  type="button"
                  onClick={() => {
                    const single = partBoxes.find((b) => !!b.audioResult?.audioDataUrl);
                    if (single?.audioResult) {
                      onSendToCleaner(
                        single.audioResult.audioDataUrl,
                        getBoxFilename(single),
                        single.audioResult.linkId
                      );
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-bold cursor-pointer"
                >
                  Open {ft.cleaner} →
                </button>
              )}
              {completedCount === 1 && onSendToTranscribe && (
                <button
                  type="button"
                  onClick={() => {
                    const single = partBoxes.find((b) => !!b.audioResult?.audioDataUrl);
                    if (single?.audioResult) {
                      onSendToTranscribe(
                        single.audioResult.audioDataUrl,
                        getBoxFilename(single),
                        single.text,
                        single.audioResult.linkId
                      );
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold cursor-pointer"
                >
                  Skip to {ft.transcribe} →
                </button>
              )}
              {completedCount >= 2 && onSendToMerger && (
                <button
                  type="button"
                  onClick={() => {
                    const ready: PipelineVoiceoverPart[] = partBoxes
                      .filter((b) => !!b.audioResult?.audioDataUrl)
                      .map((b) => ({
                        id: b.id,
                        partNumber: b.partNumber,
                        title: getBoxDisplayName(b),
                        dataUrl: b.audioResult!.audioDataUrl,
                        durationSeconds: b.audioResult!.durationSeconds,
                      }));
                    onSendToMerger(ready);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-sm font-bold cursor-pointer"
                >
                  Merge {completedCount} Parts →
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal 1: Split Long Script */}
      {isSplitModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSplitModalOpen(false);
          }}
        >
          <div className="relative w-full max-w-2xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141922]">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Split className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                Smart Script Splitter
              </h3>
              <button
                type="button"
                onClick={() => setIsSplitModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>Target: <strong className="text-blue-600 dark:text-blue-400">~{targetWordsPerPart} words / part</strong></span>
                <span className="text-xs text-slate-500 dark:text-slate-400">{driverLimits.modelName}</span>
              </div>
              <textarea
                value={rawScriptInput}
                onChange={(e) => setRawScriptInput(e.target.value)}
                rows={10}
                placeholder="Paste your long script here. It splits cleanly at sentence boundaries."
                className="w-full p-4 rounded-2xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-slate-900 dark:text-slate-100 text-sm leading-relaxed outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex justify-end gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141922]">
              <button
                type="button"
                onClick={() => setIsSplitModalOpen(false)}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSplitScript}
                disabled={!rawScriptInput.trim()}
                className="px-5 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-blue-600 to-indigo-600 text-white disabled:opacity-40 cursor-pointer"
              >
                Split Into Parts
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Master Audio Settings */}
      {isMasterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsMasterModalOpen(false);
          }}
        >
          <div className="relative w-full max-w-xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141922]">
              <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Wand2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                Master Audio &amp; Subtitles
              </h3>
              <button
                type="button"
                onClick={() => setIsMasterModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-3.5 text-sm text-slate-800 dark:text-slate-200">
              <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={masterSettings.noiseReduction}
                  onChange={(e) =>
                    setMasterSettings({ ...masterSettings, noiseReduction: e.target.checked })
                  }
                  className="accent-blue-500 w-4 h-4"
                />
                <span>Noise reduction + 80Hz rumble filter</span>
              </label>
              <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={masterSettings.loudnessNormalize}
                  onChange={(e) =>
                    setMasterSettings({ ...masterSettings, loudnessNormalize: e.target.checked })
                  }
                  className="accent-blue-500 w-4 h-4"
                />
                <span>Loudness normalization (-14 LUFS)</span>
              </label>
              <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={masterSettings.silenceCut}
                  onChange={(e) =>
                    setMasterSettings({ ...masterSettings, silenceCut: e.target.checked })
                  }
                  className="accent-blue-500 w-4 h-4"
                />
                <span>Trim long silence gaps (&gt; 0.5s)</span>
              </label>
              <label className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={masterSettings.generateSrt}
                  onChange={(e) =>
                    setMasterSettings({ ...masterSettings, generateSrt: e.target.checked })
                  }
                  className="accent-blue-500 w-4 h-4"
                />
                <span className="font-semibold text-slate-900 dark:text-white">Generate .SRT subtitles</span>
              </label>

              {masterSettings.generateSrt && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Subtitle Style
                  </label>
                  <select
                    value={masterSettings.scriptStyle}
                    onChange={(e) =>
                      setMasterSettings({
                        ...masterSettings,
                        scriptStyle: e.target.value as typeof masterSettings.scriptStyle,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 text-sm text-slate-900 dark:text-slate-100 outline-none"
                  >
                    <option value="roman">Roman Hinglish</option>
                    <option value="devanagari">Devanagari Hindi</option>
                    <option value="english">English</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141922]">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">{masterProgress}</span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsMasterModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleMasterAudio}
                  disabled={isMastering}
                  className="px-5 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-purple-600 to-violet-600 text-white disabled:opacity-40 cursor-pointer"
                >
                  {isMastering ? "Mastering..." : "Start Mastering"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: View SRT Subtitles */}
      {isSrtModalOpen && masterResult?.srtContent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsSrtModalOpen(false);
          }}
        >
          <div className="relative w-full max-w-2xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141922] gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-base text-slate-900 dark:text-white">Generated Subtitles (.SRT)</h3>
                <InlineRename
                  value={stripFileExtension(masterResult.srtFilename || `${persona.id}-srtraw-01.srt`)}
                  extension=".srt"
                  size="xs"
                  onRename={async (newName) => {
                    const nextSrtFilename = `${newName}.srt`;
                    setMasterResult((prev) =>
                      prev ? { ...prev, srtFilename: nextSrtFilename } : prev
                    );
                    if (masterResult.srtVaultId) {
                      await renameSrtInQueue(masterResult.srtVaultId, newName);
                    }
                  }}
                />
              </div>
              <button
                type="button"
                onClick={() => setIsSrtModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 p-5 bg-slate-50 dark:bg-[#12161e] overflow-y-auto">
              <textarea
                readOnly
                value={masterResult.srtContent}
                className="w-full h-80 bg-transparent text-sm font-mono text-slate-800 dark:text-slate-200 resize-none outline-none leading-relaxed"
              />
            </div>
            <div className="flex justify-end gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141922]">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(masterResult.srtContent || "");
                  setCopiedSrt(true);
                  setTimeout(() => setCopiedSrt(false), 1500);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
              >
                {copiedSrt ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-4 h-4" />}
                {copiedSrt ? "Copied" : "Copy"}
              </button>
              <a
                href={`data:text/plain;charset=utf-8,${encodeURIComponent(masterResult.srtContent)}`}
                download={masterResult.srtFilename || `${persona.id}-srtraw-01.srt`}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-bold"
              >
                <Download className="w-4 h-4" />
                Download .SRT
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
