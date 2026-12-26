"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  Upload,
  FileAudio,
  FileText,
  Copy,
  Check,
  Download,
  AlertCircle,
  Sliders,
  Sparkles,
  RefreshCw,
  Cpu,
  Languages,
  Key,
  Scissors,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Eye,
  Code,
  Smartphone,
  Monitor,
  CheckCircle2,
  Edit3,
  FolderArchive,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Link2,
  Zap,
} from "lucide-react";
import { TTSPoolState, getRemainingRequests } from "@/lib/tts-projects";
import { parseSrtCues, cuesToSrt, formatSrtTime, SrtCue } from "@/lib/srt-chunker";
import { prepareAudioChunks, encodeAudioRange, ChunkDecodeError, type AudioChunk, type AudioChunkRange } from "@/lib/audio-chunker";
import {
  saveAudioToQueue,
  saveSrtToQueue,
  renameSrtInQueue,
} from "@/lib/audio-storage";
import { PersonaConfig } from "@/lib/personas";
import {
  createLinkId,
  generateStructuredName,
  isStructuredName,
  stripFileExtension,
} from "@/lib/file-naming";
import { numberedTitle, useFeatureTitles } from "@/lib/feature-titles";
import InlineRename from "@/components/ui/InlineRename";
import { GEMINI_AUDIO_FLASH_MODELS } from "@/lib/gemini-text-models";
import { buildRetrySubrange, compareChunkCaptions, detectSubtitleTiming, findMissingCaptions, nextRetryTemperature, replaceChunkCues } from "@/lib/chunk-review";

export interface ChunkStatusItem {
  index: number;
  offsetSec: number;
  durationSec: number;
  status: "pending" | "processing" | "done" | "error";
  cuesCount?: number;
  review?: ReturnType<typeof findMissingCaptions>;
  error?: string;
  retryFeedback?: string;
}

export interface UploadProgressState {
  stage: "idle" | "uploading" | "slicing" | "processing" | "transcribing" | "merging" | "formatting" | "finalizing" | "done" | "error";
  percent: number;
  loadedMB: number;
  totalMB: number;
  elapsedSec: number;
  totalChunks: number;
  currentChunkIndex: number;
  chunksList: ChunkStatusItem[];
  currentStepIndex?: number;
  stepDetail: string;
  smartTitle?: string;
}

export type ScriptStyleType = "auto" | "manual";

interface ScriptModeOption {
  id: ScriptStyleType;
  label: string;
  badge: string;
  desc: string;
}

const SCRIPT_MODE_OPTIONS: ScriptModeOption[] = [
  {
    id: "auto",
    label: "Auto Detect",
    badge: "Recommended",
    desc: "Auto-detects the spoken language and transcribes exactly as spoken.",
  },
  {
    id: "manual",
    label: "Manual Select",
    badge: "All Languages",
    desc: "Choose the language manually. The engine transcribes in that language.",
  },
];

// Whisper-supported languages (subset of 99+ — most used first)
const MANUAL_LANGUAGES = [
  { code: "hi", label: "Hindi (Devanagari)" },
  { code: "en", label: "English" },
  { code: "hinglish", label: "Hinglish (Roman)" },
  { code: "bn", label: "Bengali" },
  { code: "mr", label: "Marathi" },
  { code: "te", label: "Telugu" },
  { code: "ta", label: "Tamil" },
  { code: "gu", label: "Gujarati" },
  { code: "kn", label: "Kannada" },
  { code: "ml", label: "Malayalam" },
  { code: "pa", label: "Punjabi" },
  { code: "ur", label: "Urdu" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "ar", label: "Arabic" },
  { code: "pt", label: "Portuguese" },
  { code: "ru", label: "Russian" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Chinese" },
  { code: "ne", label: "Nepali" },
  { code: "sa", label: "Sanskrit" },
  { code: "or", label: "Odia" },
  { code: "as", label: "Assamese" },
];

type EngineId =
  | "groq-whisper-turbo"
  | "groq-whisper-v3"
  | "gemini-3.5-transcribe"
  | "gemini-helium"
  | "gemini-4-hydrogen"
  | "gemini-3.8-flash"
  | "gemini-3.6-flash"
  | "gemini-3-flash-preview"
  | "gemini-3-flash"
  | "gemini-3.5-flash-lite"
  | "gemini-3.1-flash-lite"
  | "gemini-2.5-flash"
  | "gemini-2.5-flash-lite"
  | "gemini-1.5-flash";

const ENGINE_LABELS: Record<string, string> = {
  "groq-whisper-turbo": "Groq Whisper Large v3 Turbo",
  "groq-whisper-v3": "Groq Whisper Large v3",
  "gemini-3.5-transcribe": "Google Gemini 3.5 Transcribe (Dedicated STT • 3 RPM / 25 RPD)",
  ...Object.fromEntries(GEMINI_AUDIO_FLASH_MODELS.map((m) => [m.id, `Google ${m.label}`])),
  "gemini-3-flash": "Google Gemini 3 Flash",
  "gemini-1.5-flash": "Google Gemini 1.5 Flash (Legacy → 2.5 Lite)",
};

interface AudioToSrtTabProps {
  poolState: TTSPoolState;
  onOpenKeys: () => void;
  activePersona?: PersonaConfig;
  initialFile?: File | null;
  initialSourceLabel?: string | null;
  initialSrt?: string | null;
  initialSrtName?: string | null;
  initialScript?: string | null;
  initialLinkId?: string | null;
  onSendToSrtCleaner?: (srtContent: string, audioFile?: File | null, audioLabel?: string | null, scriptText?: string | null, linkId?: string | null) => void;
  onManualFileSelect?: () => void;
}

function formatClock(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "00:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const ms = Math.floor((seconds % 1) * 10);
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${ms}`;
}

function createSrtVaultId(): string {
  return `srt_raw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function startElapsedTimer(): () => number {
  const start = performance.now();
  return () => (performance.now() - start) / 1000;
}

const CHUNK_LENGTH_OPTIONS = [
  { seconds: 30, label: "30 seconds" },
  { seconds: 45, label: "45 seconds" },
  { seconds: 60, label: "1 minute (default)" },
  { seconds: 120, label: "2 minutes" },
  { seconds: 180, label: "3 minutes" },
  { seconds: 240, label: "4 minutes" },
  { seconds: 300, label: "5 minutes" },
] as const;

const formatChunkLengthLabel = (seconds: number) =>
  seconds < 60 ? `${seconds}s` : `${seconds / 60} min`;

export default function AudioToSrtTab({
  poolState,
  onOpenKeys,
  activePersona,
  initialFile,
  initialSourceLabel,
  initialSrt,
  initialSrtName,
  initialScript,
  initialLinkId,
  onSendToSrtCleaner,
  onManualFileSelect,
}: AudioToSrtTabProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(initialFile || null);
  const [engine, setEngine] = useState<EngineId>(
    () => (poolState.defaultSttModel as EngineId) || "groq-whisper-turbo"
  );
  const [selectedProjectId, setSelectedProjectId] = useState(poolState.activeProjectId);
  const [scriptStyle, setScriptStyle] = useState<ScriptStyleType>("auto");
  const [language, setLanguage] = useState("hi");
  const [maxWordsPerLine, setMaxWordsPerLine] = useState(8);
  const [minWordsPerLine, setMinWordsPerLine] = useState(5);
  const [ignoreDuration, setIgnoreDuration] = useState(true);
  const [showAdvancedPrompt, setShowAdvancedPrompt] = useState(false);
  const [customPrompt, setCustomPrompt] = useState("");

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressState, setProgressState] = useState<UploadProgressState>({
    stage: "idle",
    percent: 0,
    loadedMB: 0,
    totalMB: 0,
    elapsedSec: 0,
    totalChunks: 1,
    currentChunkIndex: 0,
    chunksList: [],
    currentStepIndex: 0,
    stepDetail: "",
  });
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const [chunkRun, setChunkRun] = useState<{ file: File; chunks: AudioChunkRange[]; duration: number } | null>(null);
  const [retryingChunk, setRetryingChunk] = useState<number | null>(null);
  const [retryingIssueKey, setRetryingIssueKey] = useState<string | null>(null);
  const retryAttemptsRef = useRef<Record<string, number>>({});
  const playbackRange = useRef<AudioChunkRange | null>(null);
  const [selectedChunk, setSelectedChunk] = useState<number | null>(null);
  const [showTimingIssues, setShowTimingIssues] = useState(false);
  const chunkRequest = useRef<AbortController | null>(null);
  const visibleChunks = chunkRun?.file === selectedFile ? chunkRun.chunks : [];
  useEffect(() => () => chunkRequest.current?.abort(), [selectedFile]);


  const [srtResult, setSrtResult] = useState<string | null>(null);
  const [srtName, setSrtName] = useState<string>("");
  const [srtVaultId, setSrtVaultId] = useState<string | null>(null);
  const [srtLinkId, setSrtLinkId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [timingMeta, setTimingMeta] = useState<{
    coveragePct: number;
    largestGapSec: number;
    largestGapAt: number;
    retried: boolean;
    estimated: boolean;
  } | null>(null);
  // Server-confirmed exact upload size (browser -> /api/transcribe -> Groq/Gemini).
  // Groq does not echo byte count, so the backend reports audioBuffer.length.
  const [uploadMeta, setUploadMeta] = useState<{
    bytes: number;
    mb: number;
    display: string;
    fileName?: string;
  } | null>(null);
  const [scriptFixState, setScriptFixState] = useState<{
    needed: boolean;
    fixed: boolean;
    changed: number;
  } | null>(null);
  const [fixingUrdu, setFixingUrdu] = useState(false);
  const [showSyncFix, setShowSyncFix] = useState(false);
  const [chunkSeconds, setChunkSeconds] = useState(60);
  const ft = useFeatureTitles();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // ─── Synchronized Live Preview State ───
  const [viewMode, setViewMode] = useState<"sync-preview" | "raw-srt">("sync-preview");
  const [canvasMode, setCanvasMode] = useState<"reel" | "landscape">("reel");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [editingCueId, setEditingCueId] = useState<number | null>(null);
  const [vaultSaved, setVaultSaved] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeCueRef = useRef<HTMLDivElement | null>(null);

  // Sync selectedFile with audioUrl
  useEffect(() => {
    if (selectedFile) {
      const url = URL.createObjectURL(selectedFile);
      setAudioUrl(url);
      setIsPlaying(false);
      setCurrentTime(0);
      playbackRange.current = null;
      setSelectedChunk(null);
      setShowTimingIssues(false);
      return () => {
        URL.revokeObjectURL(url);
      };
    } else {
      setAudioUrl(null);
    }
  }, [selectedFile]);

  useEffect(() => {
    if (initialFile) {
      setSelectedFile(initialFile);
      setChunkRun(null);
      setSrtResult(null);
    }
  }, [initialFile]);

  useEffect(() => {
    // Echo-guard: do not overwrite the SRT already on display when returning
    // from Send-to-Cleaner (prevents stale shared pipelineSrt from clobbering a fresh result).
    if (initialSrt && initialSrt !== srtResult) {
      setSrtResult(initialSrt);
      if (initialSrtName) {
        setSrtName(stripFileExtension(initialSrtName));
      } else if (!srtName) {
        setSrtName(
          generateStructuredName({
            stage: "srtraw",
            persona: activePersona,
            sourceFilename: selectedFile?.name,
          })
        );
      }
      setViewMode("sync-preview");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSrt, initialSrtName]);

  // Keep SRT name synced if renamed from Asset Vault
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ kind: "audio" | "srt"; id: string; name: string }>).detail;
      if (!detail || detail.kind !== "srt") return;
      if (srtVaultId && detail.id === srtVaultId) {
        setSrtName(detail.name);
      }
    };
    window.addEventListener("vault-item-renamed", handler);
    return () => window.removeEventListener("vault-item-renamed", handler);
  }, [srtVaultId]);

  // Clear SRT output if deleted or cleared in Asset Vault
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ all: boolean; id?: string }>).detail;
      if (!detail) return;
      if (detail.all || (detail.id && srtVaultId === detail.id)) {
        setSrtResult(null);
        setSrtName("");
        setSrtVaultId(null);
        setVaultSaved(false);
      }
    };
    window.addEventListener("vault-srt-deleted", handler);
    return () => window.removeEventListener("vault-srt-deleted", handler);
  }, [srtVaultId]);

  // Linked ground-truth script (Studio se aayi ho to) — cleaner ko forward hogi.
  const [contextScript, setContextScript] = useState<string | null>(initialScript || null);
  useEffect(() => {
    const incoming = initialScript || null;
    if (incoming !== contextScript) setContextScript(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialScript]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Parse SRT cues dynamically
  const cues: SrtCue[] = useMemo(() => {
    if (!srtResult) return [];
    return parseSrtCues(srtResult);
  }, [srtResult]);

  const timingIssues = useMemo(
    () => showTimingIssues && chunkRun ? detectSubtitleTiming(cues, chunkRun.duration) : [],
    [showTimingIssues, cues, chunkRun],
  );
  const playingChunk = isPlaying ? visibleChunks.find((chunk) =>
    currentTime >= chunk.offsetSec && currentTime < chunk.offsetSec + chunk.durationSec
  ) : undefined;

  useEffect(() => {
    if (!isPlaying) return;
    let frame: number;
    const stopAtChunkEnd = () => {
      const player = audioRef.current;
      const range = playbackRange.current;
      if (!player) return;
      const end = range ? Math.min(player.duration, range.offsetSec + range.durationSec) : Infinity;
      if (player.currentTime >= end) {
        player.pause();
        player.currentTime = end;
        playbackRange.current = null;
        setCurrentTime(end);
        return;
      }
      frame = requestAnimationFrame(stopAtChunkEnd);
    };
    frame = requestAnimationFrame(stopAtChunkEnd);
    return () => cancelAnimationFrame(frame);
  }, [isPlaying]);

  // Find currently active cue based on currentTime
  const activeCueIndex = useMemo(() => {
    if (!cues.length) return -1;
    return cues.findIndex((c) => currentTime >= c.start && currentTime <= c.end);
  }, [cues, currentTime]);

  const currentCue = activeCueIndex !== -1 ? cues[activeCueIndex] : null;

  // Auto-scroll transcript list to active cue
  useEffect(() => {
    if (autoScroll && activeCueRef.current) {
      activeCueRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [activeCueIndex, autoScroll]);

  const activeProject =
    poolState.projects.find((p) => p.id === selectedProjectId) ||
    poolState.projects.find((p) => p.id === poolState.activeProjectId) ||
    poolState.projects[0];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setChunkRun(null);
      setError(null);
      setUploadMeta(null);
      // External file selected — studio context script is now stale
      onManualFileSelect?.();
      setProgressState({ stage: "idle", percent: 0, loadedMB: 0, totalMB: 0, elapsedSec: 0, totalChunks: 1, currentChunkIndex: 0, chunksList: [], currentStepIndex: 0, stepDetail: "" });
    }
  };

  // Step 4+5 (shared): formatting → smart title → vault save → done.
  // Shared by single-pass (XHR) and chunked (fetch).
  const finalizeTranscription = async (
    srtText: string,
    timing: {
      coveragePct: number;
      largestGapSec: number;
      largestGapAt: number;
      retried: boolean;
      estimated: boolean;
    } | null,
    sourceAudioFile?: File | null
  ) => {
    // Stop every elapsed timer here — otherwise "Done (Ns)" keeps counting forever.
    if (timerRef.current) clearInterval(timerRef.current);
    setSrtResult(srtText);
    if (timing) setTimingMeta(timing);

    const isHinglishFx = scriptStyle === "manual" && language === "hinglish";
    const effectiveScriptFx = isHinglishFx ? "roman" : scriptStyle === "auto" ? "auto" : "manual";

    // Step 4: Formatting
    setProgressState((prev) => ({
      ...prev,
      stage: "formatting",
      currentStepIndex: 4,
      stepDetail: "Formatting subtitle cues & applying word limits...",
    }));

    const parsedCues = parseSrtCues(srtText);
    const audioTarget = sourceAudioFile || selectedFile;
    const srtBaseName = generateStructuredName({
      stage: "srtraw",
      persona: activePersona,
      sourceFilename: audioTarget?.name,
    });
    const newSrtVaultId = createSrtVaultId();
    setSrtName(srtBaseName);
    setSrtVaultId(newSrtVaultId);

    // Step 5: Vault Save
    setProgressState((prev) => ({
      ...prev,
      stage: "finalizing",
      currentStepIndex: 5,
      stepDetail: `Saving "${srtBaseName}" to Asset Vault...`,
      smartTitle: srtBaseName,
    }));

    // 1. Save SRT to Asset Vault (IndexedDB 20 SRTs FIFO)
    const activeLinkId = initialLinkId || createLinkId();
    setSrtLinkId(activeLinkId);
    try {
      await saveSrtToQueue({
        id: newSrtVaultId,
        name: srtBaseName,
        sourceTab: "audio-to-srt",
        cuesCount: parsedCues.length,
        srtContent: srtText,
        scriptStyle: effectiveScriptFx,
        filename: `${srtBaseName}.srt`,
        linkId: activeLinkId,
      });
    } catch (storageErr) {
      console.warn("Failed to persist SRT to Asset Vault:", storageErr);
    }

    // 2. Also persist audio in Asset Vault — File -> base64 dataUrl (independent of SRT save)
    if (audioTarget && audioTarget instanceof Blob) {
      try {
        const dataUrl: string = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(audioTarget);
        });
        const ext = audioTarget.name?.split(".").pop()?.toLowerCase() || "mp3";
        const audioVaultName =
          audioTarget.name && isStructuredName(audioTarget.name)
            ? stripFileExtension(audioTarget.name)
            : generateStructuredName({
                stage: "raw",
                persona: activePersona,
                sourceFilename: audioTarget.name,
              });
        await saveAudioToQueue({
          name: audioVaultName,
          sourceTab: "audio-to-srt",
          durationSeconds: duration,
          sizeBytes: audioTarget.size,
          dataUrl,
          format: ext,
          linkId: activeLinkId,
        });
      } catch (audioSaveErr) {
        console.warn("Audio vault save skipped:", audioSaveErr);
      }
    }

    setVaultSaved(true);

    setProgressState((prev) => ({
      ...prev,
      stage: "done",
      percent: 100,
      currentStepIndex: 5,
      stepDetail: "All steps complete! Live Sync Preview active.",
      smartTitle: srtBaseName,
    }));
    setViewMode("sync-preview");
  };

  const handleManualSaveToVault = async () => {
    if (!srtResult || retryingChunk !== null) return;
    const parsedCues = parseSrtCues(srtResult);
    const srtBaseName =
      srtName ||
      generateStructuredName({
        stage: "srtraw",
        persona: activePersona,
        sourceFilename: selectedFile?.name,
      });
    const vaultId = srtVaultId || createSrtVaultId();
    setSrtName(srtBaseName);
    setSrtVaultId(vaultId);

    const manualLinkId = srtLinkId || initialLinkId || createLinkId();
    setSrtLinkId(manualLinkId);
    try {
      await saveSrtToQueue({
        id: vaultId,
        name: srtBaseName,
        sourceTab: "audio-to-srt",
        cuesCount: parsedCues.length,
        srtContent: srtResult,
        filename: `${srtBaseName}.srt`,
        linkId: manualLinkId,
      });

      if (selectedFile && selectedFile instanceof Blob) {
        const dataUrl: string = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(selectedFile);
        });
        const ext = selectedFile.name?.split(".").pop()?.toLowerCase() || "mp3";
        const audioVaultName =
          selectedFile.name && isStructuredName(selectedFile.name)
            ? stripFileExtension(selectedFile.name)
            : generateStructuredName({
                stage: "raw",
                persona: activePersona,
                sourceFilename: selectedFile.name,
              });
        await saveAudioToQueue({
          name: audioVaultName,
          sourceTab: "audio-to-srt",
          durationSeconds: duration,
          sizeBytes: selectedFile.size,
          dataUrl,
          format: ext,
          linkId: manualLinkId,
        });
      }
      setVaultSaved(true);
      setTimeout(() => setVaultSaved(false), 2500);
    } catch (e) {
      console.warn("Manual save to vault failed:", e);
    }
  };

  const transcriptionParams = (effectiveScript: string, effectiveLang: string) => ({
    engine,
    scriptStyle: effectiveScript,
    groqApiKey: poolState.groqApiKey || "",
    geminiApiKey: activeProject?.apiKey || "",
    language: effectiveLang,
    maxWordsPerLine: String(maxWordsPerLine),
    minWordsPerLine: String(minWordsPerLine),
    ignoreDuration: String(ignoreDuration),
    prompt: customPrompt,
  });

  const requestChunk = async (
    range: AudioChunkRange,
    chunk: AudioChunk,
    total: number,
    params: ReturnType<typeof transcriptionParams>,
    signal: AbortSignal,
    temperature?: number,
  ) => {
    const body = new FormData();
    body.append("audio", chunk.blob, `chunk-${range.index + 1}-of-${total}.wav`);
    body.append("durationSeconds", String(range.durationSec));
    if (temperature !== undefined) body.append("temperature", String(temperature));
    for (const [name, value] of Object.entries(params)) body.append(name, value);

    const response = await fetch("/api/transcribe", { method: "POST", body, signal });
    const data = await response.json();
    if (!response.ok && !(response.status === 400 && data.error === "Whisper did not detect any speech in the audio")) {
      throw new Error(data.error || `Transcription failed (HTTP ${response.status})`);
    }
    const localCues = parseSrtCues(String(data.srtContent ?? ""));
    const review = findMissingCaptions(chunk.energy, range.durationSec, localCues);
    return { localCues, review, bytes: Number(data.upload?.bytes ?? chunk.blob.size) };
  };

  const updateChunk = (chunk: AudioChunkRange, update: Partial<ChunkStatusItem>) => {
    setProgressState((prev) => ({
      ...prev,
      chunksList: prev.chunksList.map((item) => item.index === chunk.index + 1 ? { ...item, ...update } : item),
    }));
  };

  const chunkTiming = (merged: SrtCue[], totalDuration: number, estimated: boolean, retried: boolean) => {
    let covered = 0;
    let end = 0;
    let largestGapSec = 0;
    let largestGapAt = 0;
    for (const cue of [...merged, { start: totalDuration, end: totalDuration }]) {
      const start = Math.min(totalDuration, cue.start);
      const cueEnd = Math.min(totalDuration, cue.end);
      if (start - end > largestGapSec) {
        largestGapSec = start - end;
        largestGapAt = end;
      }
      covered += Math.max(0, cueEnd - Math.max(start, end));
      end = Math.max(end, cueEnd);
    }
    return {
      coveragePct: Math.round(covered / totalDuration * 100),
      largestGapSec: Math.round(largestGapSec * 10) / 10,
      largestGapAt: Math.round(largestGapAt * 10) / 10,
      retried,
      estimated,
    };
  };

  const transcribeChunked = async (file: File, params: ReturnType<typeof transcriptionParams>) => {
    const controller = new AbortController();
    chunkRequest.current = controller;
    setProgressState((prev) => ({
      ...prev,
      stage: "slicing",
      stepDetail: `Preparing audio ranges up to ${formatChunkLengthLabel(chunkSeconds)}...`,
    }));

    try {
      const { chunks, totalDuration, encodeRange } = await prepareAudioChunks(file, chunkSeconds);
      controller.signal.throwIfAborted();
      retryAttemptsRef.current = {};
      setSrtResult(null);
      setSrtVaultId(null);
      setVaultSaved(false);
      setSelectedChunk(null);
      setShowTimingIssues(false);
      setChunkRun({ file, chunks, duration: totalDuration });
      setProgressState((prev) => ({
        ...prev,
        stage: "transcribing",
        totalChunks: chunks.length,
        chunksList: chunks.map((chunk) => ({
          index: chunk.index + 1,
          offsetSec: chunk.offsetSec,
          durationSec: chunk.durationSec,
          status: "pending",
        })),
      }));

      const elapsed = startElapsedTimer();
      timerRef.current = setInterval(() => {
        const elapsedSec = elapsed();
        setProgressState((prev) => ({ ...prev, elapsedSec }));
      }, 100);

      const merged: SrtCue[] = [];
      let confirmedBytes = 0;
      let failed = 0;
      for (const chunk of chunks) {
        const number = chunk.index + 1;
        setProgressState((prev) => ({
          ...prev,
          currentChunkIndex: number,
          stepDetail: `Transcribing chunk ${number} of ${chunks.length}...`,
        }));
        updateChunk(chunk, { status: "processing" });
        try {
          const result = await requestChunk(chunk, encodeRange(chunk), chunks.length, params, controller.signal);
          controller.signal.throwIfAborted();
          confirmedBytes += result.bytes;
          const chunkCues = replaceChunkCues([], chunk, result.localCues);
          merged.push(...chunkCues);
          updateChunk(chunk, { status: "done", cuesCount: chunkCues.length, review: result.review });
        } catch (err) {
          if (controller.signal.aborted) return;
          failed++;
          updateChunk(chunk, { status: "error", error: err instanceof Error ? err.message : "Request failed" });
        }
        setProgressState((prev) => ({ ...prev, percent: Math.round(number / chunks.length * 100) }));
      }

      const mb = Math.round(confirmedBytes / 1024 / 1024 * 100) / 100;
      setUploadMeta({
        bytes: confirmedBytes,
        mb,
        display: mb >= 1 ? `${mb} MB` : `${Math.round(confirmedBytes / 1024)} KB`,
        fileName: file.name,
      });

      if (merged.length) {
        const srt = cuesToSrt(merged, 0);
        await finalizeTranscription(srt, chunkTiming(merged, totalDuration, params.engine.startsWith("gemini"), false), file);
        if (/[؀-ۿ]/.test(srt) && ["auto", "hi"].includes(params.language)) {
          setScriptFixState({ needed: true, fixed: false, changed: 0 });
        }
      } else {
        setProgressState((prev) => ({ ...prev, stage: "done", stepDetail: "No subtitles produced. Review the chunks below." }));
      }
      if (failed) {
        setError(`${failed} of ${chunks.length} chunks failed. Retry them in Chunk review.`);
        setProgressState((prev) => ({ ...prev, stage: "error", stepDetail: "Transcription finished with failed chunks." }));
      }
    } catch (err) {
      if (!controller.signal.aborted) throw err;
    } finally {
      if (timerRef.current) clearInterval(timerRef.current);
      chunkRequest.current = null;
    }
  };

  const applySmartRetry = async (
    ownerChunk: AudioChunkRange,
    targetRange: AudioChunkRange,
    attemptKey: string,
    issueKey: string | null,
    rangeLabel?: string,
  ) => {
    if (!chunkRun || chunkRun.file !== selectedFile || isProcessing || fixingUrdu || chunkRequest.current) return;
    if (targetRange.durationSec < 0.2) return;
    const controller = new AbortController();
    chunkRequest.current = controller;
    const attempt = retryAttemptsRef.current[attemptKey] ?? 0;
    const temperature = nextRetryTemperature(attempt);
    retryAttemptsRef.current[attemptKey] = attempt + 1;

    setRetryingChunk(ownerChunk.index);
    setRetryingIssueKey(issueKey);
    setSelectedChunk(ownerChunk.index);
    setError(null);
    updateChunk(ownerChunk, { error: undefined, retryFeedback: undefined });
    try {
      const hinglish = scriptStyle === "manual" && language === "hinglish";
      const params = transcriptionParams(
        hinglish ? "roman" : scriptStyle,
        scriptStyle === "auto" ? "auto" : hinglish ? "hi" : language,
      );
      const audioSegment = await encodeAudioRange(chunkRun.file, targetRange);
      controller.signal.throwIfAborted();
      const result = await requestChunk(
        targetRange,
        audioSegment,
        chunkRun.chunks.length,
        params,
        controller.signal,
        temperature,
      );
      controller.signal.throwIfAborted();

      const current = parseSrtCues(srtResult ?? "");
      const outsideRange = replaceChunkCues(current, targetRange, []);
      const replacement = replaceChunkCues([], targetRange, result.localCues);
      const untouched = new Set(outsideRange);
      const previous = current.filter((cue) => !untouched.has(cue)).sort((a, b) => a.start - b.start);
      if (!replacement.length && previous.length) {
        throw new Error(`Retry returned no subtitles (temp ${temperature}). The previous captions were kept.`);
      }
      const merged = [...outsideRange, ...replacement].sort((a, b) => a.start - b.start);
      const updated = cuesToSrt(merged, 0);
      const timing = chunkTiming(merged, chunkRun.duration, params.engine.startsWith("gemini") || !!timingMeta?.estimated, true);
      const change = compareChunkCaptions(previous, replacement);
      const prefix = rangeLabel ? `${rangeLabel}: ` : "";
      const summary = !replacement.length ? "Retry returned no captions."
        : change === "same" ? "Retry returned the same text and timings."
        : change === "timing" ? "Timings updated. Caption text is the same."
        : `Updated captions (${previous.length} → ${replacement.length} cues).`;
      const retryFeedback = `${prefix}${summary} (temp ${temperature})`;

      if (change !== "same" && updated && srtVaultId) {
        setSrtResult(updated);
        setTimingMeta(timing);
        try {
          await saveSrtToQueue({
            id: srtVaultId,
            name: srtName,
            sourceTab: "audio-to-srt",
            srtContent: updated,
            cuesCount: merged.length,
            scriptStyle: params.scriptStyle,
            filename: `${srtName}.srt`,
            linkId: srtLinkId || initialLinkId || undefined,
          });
          setVaultSaved(true);
        } catch {
          setVaultSaved(false);
          setError("Subtitles updated. Automatic Vault save failed.");
        }
      } else if (change !== "same" && updated) {
        await finalizeTranscription(updated, timing, chunkRun.file);
      }

      const ownerEnd = ownerChunk.offsetSec + ownerChunk.durationSec;
      const ownerCuesCount = merged.filter((cue) => cue.start < ownerEnd && cue.end > ownerChunk.offsetSec).length;
      updateChunk(ownerChunk, {
        status: "done",
        cuesCount: ownerCuesCount,
        ...(issueKey ? {} : { review: result.review }),
        retryFeedback,
      });
      if (/[؀-ۿ]/.test(updated) && ["auto", "hi"].includes(params.language)) {
        setScriptFixState({ needed: true, fixed: false, changed: 0 });
      }
      const hasOtherErrors = progressState.chunksList.some((item) => item.index !== ownerChunk.index + 1 && item.status === "error");
      setProgressState((prev) => ({
        ...prev,
        stage: hasOtherErrors ? "error" : "done",
        stepDetail: `Chunk ${ownerChunk.index + 1} · ${retryFeedback}`,
      }));
    } catch (err) {
      if (!controller.signal.aborted) updateChunk(ownerChunk, { error: err instanceof Error ? err.message : "Retry failed" });
    } finally {
      chunkRequest.current = null;
      setRetryingChunk(null);
      setRetryingIssueKey(null);
    }
  };

  const retryChunk = (chunk: AudioChunkRange) =>
    applySmartRetry(chunk, chunk, `chunk-${chunk.index}`, null);

  const retryRange = (ownerChunk: AudioChunkRange, startSec: number, endSec: number, issueKey: string) => {
    if (!chunkRun) return;
    const sub = buildRetrySubrange(startSec, endSec, chunkRun.duration, 1);
    const label = `Range ${formatClock(sub.offsetSec)}–${formatClock(sub.offsetSec + sub.durationSec)}`;
    return applySmartRetry(ownerChunk, { ...sub, index: ownerChunk.index }, issueKey, issueKey, label);
  };

  const handleTranscribe = async () => {
    if (!selectedFile) {
      setError("Please select an audio file first.");
      return;
    }

    if (engine.startsWith("groq") && !poolState.groqApiKey?.trim()) {
      setError("Groq API Key is required for Whisper. Please add your Groq key in API Settings.");
      onOpenKeys();
      return;
    }

    if (engine.startsWith("gemini") && (!activeProject || !activeProject.apiKey.trim())) {
      setError("Gemini API Key is required for Gemini Transcribe. Please select a project with a key.");
      onOpenKeys();
      return;
    }

    setIsProcessing(true);
    setChunkRun(null);
    setError(null);
    setTimingMeta(null);
    setUploadMeta(null);
    setScriptFixState(null);

    const totalFileSizeMB = parseFloat((selectedFile.size / 1024 / 1024).toFixed(1));
    setProgressState({
      stage: "uploading",
      percent: 0,
      loadedMB: 0,
      totalMB: totalFileSizeMB,
      elapsedSec: 0,
      totalChunks: 1,
      currentChunkIndex: 1,
      chunksList: [],
      currentStepIndex: 1,
      stepDetail: `Preparing audio (${totalFileSizeMB} MB) for transcription...`,
    });

    try {
      // Resolve effective script + language for backend (backward compatible)
      const isHinglish = scriptStyle === "manual" && language === "hinglish";
      const effectiveScript = isHinglish ? "roman" : scriptStyle === "auto" ? "auto" : "manual";
      const effectiveLang =
        scriptStyle === "auto" ? "auto" : isHinglish ? "hi" : language;

      try {
        await transcribeChunked(selectedFile, transcriptionParams(effectiveScript, effectiveLang));
        setIsProcessing(false);
        return;
      } catch (chunkErr) {
        if (timerRef.current) clearInterval(timerRef.current);
        if (chunkErr instanceof ChunkDecodeError) {
          console.warn("Chunking unavailable, single-pass fallback:", chunkErr.message);
        } else {
          setError(chunkErr instanceof Error ? chunkErr.message : "Chunked transcription failed");
          setProgressState((prev) => ({ ...prev, stage: "error", stepDetail: "Transcription error occurred" }));
          setIsProcessing(false);
          return;
        }
      }

      const formData = new FormData();
      formData.append("audio", selectedFile);
      for (const [name, value] of Object.entries(transcriptionParams(effectiveScript, effectiveLang))) {
        formData.append(name, value);
      }
      if (duration > 0 && isFinite(duration)) {
        formData.append("durationSeconds", duration.toString());
      }

      const xhr = new XMLHttpRequest();
      const uploadElapsed = startElapsedTimer();
      let progressEvents = 0;

      const singleList: ChunkStatusItem[] = [
        {
          index: 1,
          offsetSec: 0,
          durationSec: duration > 0 && isFinite(duration) ? duration : 60,
          status: "processing",
        },
      ];

      setProgressState({
        stage: "uploading",
        percent: 0,
        loadedMB: 0,
        totalMB: totalFileSizeMB,
        elapsedSec: 0,
        totalChunks: 1,
        currentChunkIndex: 1,
        chunksList: singleList,
        currentStepIndex: 1,
        stepDetail: `Sending audio (${totalFileSizeMB} MB) to Whisper...`,
      });

      // Show only REAL browser progress events — no animations or estimates
      xhr.upload.onprogress = (e) => {
        progressEvents++;
        if (e.lengthComputable) {
          const rawPct = Math.min(99, Math.round((e.loaded / e.total) * 100));
          const loadedMB = parseFloat((e.loaded / 1024 / 1024).toFixed(1));
          setProgressState((prev) => ({
            ...prev,
            stage: "uploading",
            percent: Math.round(rawPct * 0.45),
            loadedMB,
            totalMB: totalFileSizeMB,
            stepDetail: `Uploading: ${loadedMB} MB / ${totalFileSizeMB} MB (${rawPct}%)`,
          }));
        }
      };

      // When upload finishes and server starts processing
      xhr.upload.onload = () => {
        const uploadSecs = uploadElapsed();
        setProgressState((prev) => ({
          ...prev,
          stage: "transcribing",
          percent: 50,
          loadedMB: totalFileSizeMB,
          currentStepIndex: 3,
          stepDetail: `Audio delivered (${totalFileSizeMB} MB in ${uploadSecs.toFixed(1)}s). Whisper AI is generating word timestamps...`,
        }));

        const elapsed = startElapsedTimer();
        if (timerRef.current) clearInterval(timerRef.current);
        timerRef.current = setInterval(() => {
          const sec = Number(elapsed().toFixed(1));
          setProgressState((prev) => ({
            ...prev,
            elapsedSec: sec,
          }));
        }, 100);
      };

      xhr.onload = async () => {
        if (timerRef.current) clearInterval(timerRef.current);

        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText);
            const cuesCount = parseSrtCues(data.srtContent || "").length;
            setProgressState((prev) => ({
              ...prev,
              percent: 100,
              chunksList: prev.chunksList.map((item) => ({
                ...item,
                status: "done",
                cuesCount,
              })),
            }));
            // Server-confirmed exact upload size (fallback: local file size)
            if (data?.upload && typeof data.upload.bytes === "number") {
              setUploadMeta(data.upload);
            } else if (selectedFile) {
              const mb = Math.round((selectedFile.size / 1024 / 1024) * 100) / 100;
              setUploadMeta({
                bytes: selectedFile.size,
                mb,
                display: mb >= 1 ? `${mb} MB` : `${Math.round(selectedFile.size / 1024)} KB`,
                fileName: selectedFile.name,
              });
            }
            await finalizeTranscription(data.srtContent, data.timing || null, selectedFile);
            if (data.scriptFix) setScriptFixState(data.scriptFix);
          } catch (parseErr: any) {
            setError("Failed to parse transcription response");
            setProgressState((prev) => ({ ...prev, stage: "error", stepDetail: "Failed to parse response" }));
          }
        } else {
          try {
            const errData = JSON.parse(xhr.responseText);
            setError(errData.error || `Transcription failed (${xhr.status})`);
          } catch {
            setError(`Transcription failed (${xhr.status})`);
          }
          setProgressState((prev) => ({ ...prev, stage: "error", stepDetail: "Transcription error occurred" }));
        }
        setIsProcessing(false);
      };

      xhr.onerror = () => {
        if (timerRef.current) clearInterval(timerRef.current);
        setError("Network error: Please check your internet connection.");
        setProgressState((prev) => ({ ...prev, stage: "error" }));
        setIsProcessing(false);
      };

      xhr.open("POST", "/api/transcribe");
      xhr.send(formData);
    } catch (err: any) {
      if (timerRef.current) clearInterval(timerRef.current);
      setError(err.message || "An unexpected error occurred");
      setProgressState((prev) => ({ ...prev, stage: "error" }));
      setIsProcessing(false);
    }
  };

  const playAudio = (player: HTMLAudioElement) => {
    void player.play().catch((err) => {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError("The source audio could not be played.");
    });
  };

  const togglePlay = () => {
    const player = audioRef.current;
    if (!player) return;
    if (!player.paused) {
      player.pause();
    } else {
      playbackRange.current = null;
      playAudio(player);
    }
  };

  const seekTo = (seconds: number) => {
    if (!audioRef.current) return;
    playbackRange.current = null;
    audioRef.current.currentTime = Math.max(0, Math.min(seconds, duration || 9999));
    setCurrentTime(audioRef.current.currentTime);
  };

  const seekCueAndPlay = (cue: SrtCue) => {
    if (!audioRef.current) return;
    seekTo(cue.start);
    playAudio(audioRef.current);
  };

  const playChunk = (chunk: AudioChunkRange) => {
    const player = audioRef.current;
    if (!player) return;
    if (!player.paused && player.currentTime >= chunk.offsetSec &&
        player.currentTime < chunk.offsetSec + chunk.durationSec) {
      player.pause();
      playbackRange.current = null;
      return;
    }
    setSelectedChunk(chunk.index);
    playbackRange.current = chunk;
    player.currentTime = chunk.offsetSec;
    setCurrentTime(chunk.offsetSec);
    playAudio(player);
  };

  const cycleSpeed = () => {
    const speeds = [1, 1.25, 1.5, 2];
    const nextIdx = (speeds.indexOf(playbackRate) + 1) % speeds.length;
    const nextRate = speeds[nextIdx];
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const handleUpdateCueText = (cueId: number, newText: string) => {
    if (retryingChunk !== null) return;
    const updated = cues.map((c, i) => ((c.id || i + 1) === cueId ? { ...c, text: newText } : c));
    const newSrt = cuesToSrt(updated);
    setSrtResult(newSrt);
  };

  // If the backend could not auto-fix: Urdu lines to Devanagari (one click).
  const fixUrduScript = async () => {
    if (!srtResult || fixingUrdu || retryingChunk !== null) return;
    const hasGroq = !!poolState.groqApiKey?.trim();
    const hasGemini = !!activeProject?.apiKey?.trim();
    if (!hasGroq && !hasGemini) {
      setError("A Groq or Gemini API key is required for this fix. Add it in API Settings.");
      onOpenKeys();
      return;
    }
    setFixingUrdu(true);
    setError(null);
    try {
      const res = await fetch("/api/transform-srt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          srt: srtResult,
          task: "custom",
          customInstruction:
            "Convert ONLY the lines written in Perso-Arabic/Urdu script into Hindi Devanagari script with the SAME meaning. Lines already in Devanagari or English must stay EXACTLY unchanged.",
          script: "",
          provider: hasGroq ? "groq" : "gemini",
          model: hasGroq ? "openai/gpt-oss-20b" : "gemini-3.1-flash-lite",
          groqApiKey: poolState.groqApiKey || "",
          geminiApiKey: activeProject?.apiKey || "",
          maxWordsPerLine,
          minWordsPerLine,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to convert Urdu script to Hindi");
      setSrtResult(data.srtContent);
      setScriptFixState({ needed: true, fixed: true, changed: data.transformedCount || 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to convert Urdu script to Hindi");
    }
    setFixingUrdu(false);
  };

  // Sync Fix: constant offset vs progressive drift need different repairs.
  const transformAllCues = (fn: (c: SrtCue) => SrtCue) => {
    if (!cues.length || retryingChunk !== null) return;
    setSrtResult(cuesToSrt(cues.map(fn)));
  };
  // Shift all cues together (for constant delay).
  const shiftSync = (deltaSec: number) =>
    transformAllCues((c) => ({
      ...c,
      start: Math.max(0, c.start + deltaSec),
      end: Math.max(0.2, c.end + deltaSec),
    }));
  // Stretch or shrink the whole timeline (for gradually growing drift).
  const stretchSync = (factor: number) =>
    transformAllCues((c) => ({ ...c, start: c.start * factor, end: c.end * factor }));
  // Redistribute across the full duration by word count (instant fix for AI drift).
  const retimeProportional = () => {
    if (!cues.length || retryingChunk !== null) return;
    const totalDur = duration > 0 ? duration : cues[cues.length - 1].end;
    if (totalDur <= 0) return;
    const totalWords =
      cues.reduce((n, c) => n + c.text.split(/\s+/).filter(Boolean).length, 0) || 1;
    let t = 0;
    const out = cues.map((c) => {
      const w = c.text.split(/\s+/).filter(Boolean).length || 1;
      const nc = { ...c, start: t, end: t + (w / totalWords) * totalDur };
      t = nc.end;
      return nc;
    });
    out[out.length - 1].end = totalDur;
    setSrtResult(cuesToSrt(out));
  };

  const cuesCount = cues.length;

  return (
    <div className="space-y-5 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:space-y-4">
      {/* Compact Header */}
      <div className="shrink-0 px-5 py-4 rounded-3xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Languages className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
              Audio to SRT
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Transcribe audio and verify timestamps with live preview.
            </p>
          </div>
        </div>

        {selectedFile && initialSourceLabel && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-700 dark:text-blue-300 shrink-0">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            From {initialSourceLabel}
          </span>
        )}
      </div>

      {/* Hidden audio element for Live Sync Playback */}
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={({ currentTarget: player }) => {
            const range = playbackRange.current;
            const end = range ? Math.min(player.duration, range.offsetSec + range.durationSec) : Infinity;
            if (player.currentTime >= end) {
              player.pause();
              player.currentTime = end;
              playbackRange.current = null;
            }
            setCurrentTime(player.currentTime);
          }}
          onLoadedMetadata={() => {
            if (audioRef.current) setDuration(audioRef.current.duration || 0);
          }}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:flex-1 lg:min-h-0">
        {/* Left Column: Upload & Settings */}
        <div className="lg:col-span-5 space-y-4 min-w-0 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1.5">
          {/* Compact Upload Bar */}
          <div
            onClick={() => { if (!isProcessing && retryingChunk === null) fileInputRef.current?.click(); }}
            className="px-4 py-3.5 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-2xl bg-white dark:bg-[#181e28] flex items-center gap-3.5 cursor-pointer transition-colors shadow-sm"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,video/*,.mp3,.wav,.m4a,.aac,.mp4,.mov"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="w-10 h-10 rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <FileAudio className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              {selectedFile ? (
                <>
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{selectedFile.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {(selectedFile.size / 1024 / 1024).toFixed(2)} MB • Click to replace
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Drop or click to upload</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">MP3, WAV, M4A, MP4 (Max 25MB)</p>
                </>
              )}
            </div>
            <span className="hidden sm:inline-flex px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#12161e] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
              {selectedFile ? "Change" : "Browse"}
            </span>
          </div>

          {/* Engine & Settings */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-sm space-y-4 text-xs">
            <div>
              <label className="block text-slate-700 dark:text-slate-200 font-semibold mb-1">Transcription Engine</label>
              <select
                value={engine}
                onChange={(e) => setEngine(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium focus:outline-none focus:border-blue-500"
              >
                <option value="groq-whisper-turbo">
                  Groq Whisper Large v3 Turbo (20 RPM • 2K RPD • Ultra Fast)
                </option>
                <option value="groq-whisper-v3">
                  Groq Whisper Large v3 (20 RPM • 2K RPD • Max Accuracy)
                </option>
                <optgroup label="Gemini — Dedicated Transcribe (3 RPM / 25 RPD)">
                  <option value="gemini-3.5-transcribe">
                    Gemini 3.5 Transcribe (Plain STT • 3 RPM / 25 RPD)
                  </option>
                </optgroup>
                <optgroup label="Gemini — Multimodal (Capability Order • Helium & Hydrogen first)">
                  {GEMINI_AUDIO_FLASH_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </optgroup>
              </select>
              <p className="text-[10px] text-slate-400 mt-1">
                Groq: all 2 models • Gemini: quota models only. If transcription fails, try Flash Lite.
              </p>
            </div>

            {/* Language Mode: Auto vs Manual */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5">
                  <Languages className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                  <span>Language</span>
                </label>
                <span className="text-[10px] text-blue-700 dark:text-blue-300 font-semibold bg-blue-50 dark:bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-500/30">
                  {scriptStyle === "auto" ? "Auto Detect" : "Manual Select"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {SCRIPT_MODE_OPTIONS.map((opt) => {
                  const isSelected = scriptStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setScriptStyle(opt.id);
                        if (opt.id === "auto") setLanguage("auto");
                        else setLanguage("hi");
                      }}
                      className={`p-2.5 rounded-xl text-left transition-all border cursor-pointer flex flex-col justify-between gap-1.5 ${
                        isSelected
                          ? "bg-blue-500/10 border-blue-500 ring-1 ring-blue-500/40 shadow-2xs"
                          : "bg-slate-50 dark:bg-[#12161e] hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-slate-900 dark:text-white text-xs">
                          {opt.label}
                        </span>
                        <span
                          className={`text-[8.5px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                            isSelected ? "bg-blue-600 text-white" : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {opt.badge}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-tight">
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Manual language dropdown (shown only in manual mode) */}
              {scriptStyle === "manual" && (
                <div className="mt-2">
                  <label className="block text-slate-600 dark:text-slate-300 font-semibold mb-1 text-[11px]">
                    Manual language (output will use this)
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium focus:outline-none focus:border-blue-500"
                  >
                    {MANUAL_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12161e] p-2.5">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="chunk-length" className="font-semibold text-slate-700 dark:text-slate-200">Chunk length</label>
                <select
                  id="chunk-length"
                  value={chunkSeconds}
                  onChange={(event) => setChunkSeconds(Number(event.target.value))}
                  disabled={isProcessing || retryingChunk !== null}
                  aria-describedby="chunk-length-help"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#181e28] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-50"
                >
                  {CHUNK_LENGTH_OPTIONS.map((opt) => (
                    <option key={opt.seconds} value={opt.seconds}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <p id="chunk-length-help" className="text-[11px] text-slate-500 dark:text-slate-400">
                Audio at or below this length is sent in one request. Longer audio is split into ranges you can retry individually.
              </p>
            </div>

            {/* Advanced Model Context & Vocabulary Biasing */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50/60 dark:bg-[#12161e]/60">
              <button
                type="button"
                onClick={() => setShowAdvancedPrompt(!showAdvancedPrompt)}
                className="w-full px-3 py-2 text-left flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                  <span>AI Prompt Conditioning &amp; Custom Vocabulary</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-blue-600 dark:text-blue-400 font-bold">
                  {showAdvancedPrompt ? (
                    <>Hide <ChevronUp className="w-3 h-3" /></>
                  ) : (
                    <>View / Edit <ChevronDown className="w-3 h-3" /></>
                  )}
                </span>
              </button>
              {showAdvancedPrompt && (
                <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181e28] space-y-2">
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    This context prompt teaches the models the script and correct spellings. Add brand names or technical terms from your audio here:
                  </p>
                  <textarea
                    rows={2}
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    className="w-full p-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-[#12161e] text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 focus:outline-none focus:border-blue-500 leading-relaxed"
                  />
                  <div className="flex justify-between items-center text-[10px]">
                    <span className="text-slate-400">Effective: <b>{scriptStyle === "auto" ? "auto" : language}</b> • empty = no bias</span>
                    <button
                      type="button"
                      onClick={() => setCustomPrompt("")}
                      className="text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Word Limits */}
            <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800">
              <label className="text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                <span>Max Words / Subtitle Cue</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={maxWordsPerLine}
                  onChange={(e) => setMaxWordsPerLine(Math.min(12, Math.max(1, parseInt(e.target.value, 10) || 1)))}
                  className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold text-center focus:outline-none focus:border-blue-500"
                />
                <span className="text-[11px] text-slate-500 dark:text-slate-400">words</span>
              </div>
            </div>

            {/* Live Upload Progress & Stage Monitor Card */}
            {progressState.stage !== "idle" && (
              <div className="p-3.5 rounded-2xl border border-blue-300 dark:border-blue-500/40 bg-blue-50/70 dark:bg-blue-500/10 space-y-2.5 animate-in fade-in duration-200">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    {progressState.stage === "uploading" ? (
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
                    ) : progressState.stage === "transcribing" || progressState.stage === "slicing" ? (
                      <span className="w-2.5 h-2.5 rounded-full bg-violet-500 animate-ping" />
                    ) : progressState.stage === "done" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : progressState.stage === "error" ? (
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                    )}
                    <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      {progressState.stage === "slicing" && <><Scissors className="w-3.5 h-3.5 text-violet-500" />Preparing Audio Ranges...</>}
                      {progressState.stage === "uploading" && <><Upload className="w-3.5 h-3.5 text-blue-500" />{`Uploading (${progressState.percent}%)`}</>}
                      {progressState.stage === "transcribing" && (
                        <>
                          <Cpu className="w-3.5 h-3.5 text-indigo-500" />
                          {progressState.totalChunks > 1
                            ? `Chunk ${progressState.currentChunkIndex}/${progressState.totalChunks} Transcribing`
                            : "AI Transcribing..."}
                        </>
                      )}
                      {progressState.stage === "merging" && <><Link2 className="w-3.5 h-3.5 text-blue-500" />Merging Chunks...</>}
                      {progressState.stage === "formatting" && <><Clock className="w-3.5 h-3.5 text-blue-500" />Aligning Word Timestamps...</>}
                      {progressState.stage === "finalizing" && <><FolderArchive className="w-3.5 h-3.5 text-emerald-500" />Syncing to Vault...</>}
                      {progressState.stage === "done" && (srtResult ? "Subtitles Ready" : "Chunk review ready")}
                      {progressState.stage === "error" && "Transcription Error"}
                    </span>
                  </div>

                  <div className="text-[11px] font-mono text-slate-700 dark:text-slate-200 font-semibold">
                    {progressState.stage === "done" ? (
                      <span className="text-emerald-700 dark:text-emerald-300 font-bold">Done ({progressState.elapsedSec}s)</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-300 font-bold">
                        <Clock className="w-3 h-3" />
                        {progressState.elapsedSec}s
                      </span>
                    )}
                  </div>
                </div>

                {/* Real Progress Bar */}
                <div className="w-full bg-slate-200/80 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      progressState.stage === "done"
                        ? "bg-emerald-500"
                        : progressState.stage === "error"
                        ? "bg-rose-500"
                        : "bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-500"
                    }`}
                    style={{
                      width: `${progressState.percent}%`,
                    }}
                  />
                </div>

                {/* Real Chunk Progress Badges */}
                {progressState.totalChunks > 1 ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {progressState.chunksList.map((ch) => (
                      <span
                        key={ch.index}
                        className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md font-mono font-medium transition-colors ${
                          ch.status === "done"
                            ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 font-bold"
                            : ch.status === "processing"
                            ? "bg-blue-100 dark:bg-blue-500/25 text-blue-900 dark:text-blue-200 border border-blue-400 dark:border-blue-500/50 font-bold animate-pulse"
                            : "bg-white dark:bg-[#1e2633] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                        }`}
                        title={`Chunk ${ch.index}: ${formatClock(ch.offsetSec)} - ${formatClock(ch.offsetSec + ch.durationSec)}`}
                      >
                        {ch.status === "done" && <Check className="w-2.5 h-2.5" />}
                        {ch.status === "processing" && <Zap className="w-2.5 h-2.5" />}
                        #{ch.index}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                    <span>Single Audio Stream</span>
                    <span className="font-mono font-bold text-blue-700 dark:text-blue-300">{progressState.percent}%</span>
                  </div>
                )}

                {/* Live Step Detail Notice */}
                {progressState.stepDetail && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium italic">
                    &bull; {progressState.stepDetail}
                  </p>
                )}

                {progressState.smartTitle && (
                  <div className="flex items-center gap-1.5 text-[11px] text-blue-900 dark:text-blue-200 font-medium pt-1 border-t border-blue-200/60 dark:border-blue-500/20">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate">Saved to Vault: <b>&ldquo;{progressState.smartTitle}&rdquo;</b></span>
                  </div>
                )}
              </div>
            )}

            {/* Transcribe Button */}
            <button
              onClick={() => void handleTranscribe()}
              disabled={isProcessing || retryingChunk !== null || fixingUrdu || !selectedFile}
              className="w-full py-3 rounded-2xl text-sm font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-45 text-white transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer mt-1"
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Transcribing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Subtitles (.SRT)</span>
                </>
              )}
            </button>

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Synchronized Preview Player & SRT Output */}
        <div className="lg:col-span-7 flex flex-col space-y-3 min-w-0 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1.5">
          <div className="flex flex-col shrink-0 h-[560px] rounded-3xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            {/* Top Bar: Tabs & Action Buttons */}
          <div className="flex flex-wrap items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#12161e]/80 gap-2">
            {/* View Mode Toggle: Live Sync vs Raw SRT */}
            <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-[#181e28] border border-slate-200 dark:border-slate-700 p-1 rounded-xl text-xs font-bold">
              <button
                onClick={() => setViewMode("sync-preview")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  viewMode === "sync-preview"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Live Sync</span>
              </button>

              <button
                onClick={() => setViewMode("raw-srt")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  viewMode === "raw-srt"
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Code className="w-3.5 h-3.5" />
                <span>Raw SRT</span>
              </button>
            </div>

            {/* Actions: Rename, Save to Vault, Copy, Download */}
            {srtResult && (
              <div className="flex items-center gap-2 flex-wrap">
                <InlineRename
                  value={srtName || "subtitles"}
                  extension=".srt"
                  size="xs"
                  className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-md px-2 py-0.5 max-w-[210px]"
                  onRename={async (newName) => {
                    setSrtName(newName);
                    if (srtVaultId) {
                      await renameSrtInQueue(srtVaultId, newName);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={handleManualSaveToVault}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#181e28] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 shadow-2xs cursor-pointer"
                  title="Save or Re-sync SRT and Audio to Asset Vault"
                >
                  {vaultSaved ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <FolderArchive className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  )}
                  <span>{vaultSaved ? "Saved to Vault" : "Save to Vault"}</span>
                </button>

                <button
                  onClick={() => {
                    navigator.clipboard.writeText(srtResult);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#181e28] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 shadow-2xs cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>

                <a
                  href={`data:text/plain;charset=utf-8,${encodeURIComponent(srtResult)}`}
                  download={`${srtName || (selectedFile ? stripFileExtension(selectedFile.name) : "subtitles")}.srt`}
                  className="flex items-center gap-1 px-3 py-1 rounded-md bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-bold text-xs shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .SRT</span>
                </a>
              </div>
            )}
          </div>

          {/* Sync Health + Sync Fix strip */}
          {srtResult && cues.length > 0 && (
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181e28]">
              {scriptFixState?.needed && !scriptFixState.fixed && (
                <div className="mb-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-[11px] flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>Urdu script detected at the start (Whisper auto-detect glitch — Hindi audio was read as Urdu).</span>
                  </span>
                  <button
                    type="button"
                    onClick={fixUrduScript}
                    disabled={fixingUrdu}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-bold cursor-pointer"
                  >
                    {fixingUrdu ? "Fixing..." : "Convert to Hindi (Devanagari)"}
                  </button>
                </div>
              )}
              {scriptFixState?.fixed && (
                <div className="mb-2 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">
                  Urdu→Hindi script auto-fix applied{scriptFixState.changed > 0 ? ` (${scriptFixState.changed} cues)` : ""} — timestamps unchanged.
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {uploadMeta && (
                  <span
                    title={`Exact uploaded audio size: ${uploadMeta.bytes.toLocaleString("en-US")} bytes${uploadMeta.fileName ? ` (${uploadMeta.fileName})` : ""}`}
                    className="px-2 py-0.5 rounded-full border font-semibold bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30"
                  >
                    Uploaded: {uploadMeta.display}
                  </span>
                )}
                {timingMeta && (
                  <span
                    className={`px-2 py-0.5 rounded-full border font-semibold ${
                      timingMeta.coveragePct < 85 || timingMeta.largestGapSec > 15
                        ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30"
                        : timingMeta.estimated
                        ? "bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30"
                        : "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                    }`}
                  >
                    {timingMeta.coveragePct < 85 || timingMeta.largestGapSec > 15
                      ? `Coverage ${timingMeta.coveragePct}% • largest gap ${timingMeta.largestGapSec}s @ ${formatClock(timingMeta.largestGapAt)}`
                      : timingMeta.estimated
                      ? "AI-estimated timestamps"
                      : `Coverage ${timingMeta.coveragePct}% • Word timestamps`}
                    {timingMeta.retried ? " • auto-retry applied" : ""}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowSyncFix(!showSyncFix)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-[11px] font-bold cursor-pointer"
                >
                  <span>Sync Fix</span>
                  {showSyncFix ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              </div>
              {showSyncFix && (
                <div className="mt-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 space-y-2">
                  <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Start correct + end wrong = <b>drift</b> → Re-time or Stretch. Everything shifted = <b>offset</b> → −/+ seconds.
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={retimeProportional}
                      title="Redistribute across the full audio duration by word count (instant fix for AI drift)"
                      className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                    >
                      Proportional Re-time
                    </button>
                    <button type="button" onClick={() => shiftSync(-0.5)} className="px-2 py-1 rounded-lg bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">−0.5s</button>
                    <button type="button" onClick={() => shiftSync(0.5)} className="px-2 py-1 rounded-lg bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">+0.5s</button>
                    <button type="button" onClick={() => shiftSync(-0.1)} className="px-2 py-1 rounded-lg bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">−0.1s</button>
                    <button type="button" onClick={() => shiftSync(0.1)} className="px-2 py-1 rounded-lg bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">+0.1s</button>
                    <button type="button" onClick={() => stretchSync(0.99)} title="Shrink timeline by 1% (if subtitles run late)" className="px-2 py-1 rounded-lg bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">0.99x</button>
                    <button type="button" onClick={() => stretchSync(1.01)} title="Stretch timeline by 1% (if subtitles run early)" className="px-2 py-1 rounded-lg bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">1.01x</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Main Content Area */}
          <div className="flex-1 overflow-hidden flex flex-col">
            {srtResult && cues.length > 0 ? (
              viewMode === "sync-preview" ? (
                /* ─── LIVE SYNC PREVIEW MODE ─── */
                <div className="flex-1 flex flex-col overflow-hidden">
                  {/* Mock Video Screen Overlay */}
                  <div className="relative w-full h-56 sm:h-64 bg-slate-950 flex flex-col items-center justify-between p-4 overflow-hidden border-b border-slate-800 select-none">
                    {/* Background Visualizer / Grid */}
                    <div className="absolute inset-0 opacity-20 flex items-center justify-center pointer-events-none">
                      <div className="w-full h-full bg-[radial-gradient(#60a5fa_1px,transparent_1px)] [background-size:16px_16px]" />
                    </div>

                    {/* Top Screen Controls */}
                    <div className="relative z-10 w-full flex items-center justify-between text-xs text-slate-400">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="font-mono text-[11px] text-slate-300">
                          {currentCue ? `Cue #${currentCue.id || activeCueIndex + 1} of ${cues.length}` : "Waiting for speech..."}
                        </span>
                      </div>

                      {/* Screen Format Toggle */}
                      <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-lg p-0.5 text-[10px]">
                        <button
                          onClick={() => setCanvasMode("reel")}
                          className={`px-2 py-0.5 rounded font-semibold flex items-center gap-1 cursor-pointer ${
                            canvasMode === "reel" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
                          }`}
                        >
                          <Smartphone className="w-3 h-3" />
                          <span>9:16 Reel</span>
                        </button>
                        <button
                          onClick={() => setCanvasMode("landscape")}
                          className={`px-2 py-0.5 rounded font-semibold flex items-center gap-1 cursor-pointer ${
                            canvasMode === "landscape" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
                          }`}
                        >
                          <Monitor className="w-3 h-3" />
                          <span>16:9 Video</span>
                        </button>
                      </div>
                    </div>

                    {/* Active Subtitle Cue Overlay (Mockup Screen) */}
                    <div className="relative z-10 flex-1 flex flex-col items-center justify-center max-w-lg px-4 text-center my-2">
                      {currentCue ? (
                        <div className="space-y-2 animate-in zoom-in-95 duration-100">
                          <span className="inline-block text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                            {formatClock(currentCue.start)} → {formatClock(currentCue.end)}
                          </span>
                          <h3 className="text-xl sm:text-2xl font-black text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)] tracking-wide uppercase leading-tight font-sans">
                            {currentCue.text}
                          </h3>
                        </div>
                      ) : (
                        <div className="text-slate-400 text-xs font-mono">
                          {isPlaying ? "[ Silence / Pause ]" : "Click Play to test subtitle synchronization"}
                        </div>
                      )}
                    </div>

                    {/* Bottom Sound Spectrum Animation */}
                    <div className="relative z-10 w-full flex items-center justify-center gap-1 h-3 opacity-70">
                      {[...Array(24)].map((_, i) => (
                        <span
                          key={i}
                          className="w-1 bg-blue-400/80 rounded-full transition-all duration-75"
                          style={{
                            height: isPlaying ? `${Math.max(3, Math.sin(i * 0.5 + currentTime * 8) * 12 + 6)}px` : "3px",
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Audio Transport Bar */}
                  <div className="p-3 bg-slate-900 border-b border-slate-800 text-white flex flex-col gap-2">
                    <div className="flex items-center gap-3">
                      {/* Play/Pause */}
                      <button
                        onClick={togglePlay}
                        disabled={!audioUrl}
                        className="w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shrink-0 font-bold transition-transform active:scale-95 shadow-sm shadow-blue-500/30 cursor-pointer"
                        title={isPlaying ? "Pause" : "Play"}
                      >
                        {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                      </button>

                      {/* Restart */}
                      <button
                        onClick={() => seekTo(0)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white transition-colors shrink-0 cursor-pointer"
                        title="Restart from beginning"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>

                      {/* Scrubber Range */}
                      <div className="flex-1 flex flex-col gap-1">
                        <input
                          type="range"
                          min={0}
                          max={duration || 100}
                          step={0.05}
                          value={currentTime}
                          onChange={(e) => seekTo(parseFloat(e.target.value))}
                          className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                        />
                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                          <span className="text-blue-400 font-bold">{formatClock(currentTime)}</span>
                          <span>{formatClock(duration)}</span>
                        </div>
                      </div>

                      {/* Speed & Mute */}
                      <button
                        onClick={cycleSpeed}
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-blue-300 border border-slate-700 cursor-pointer shrink-0"
                      >
                        {playbackRate}x
                      </button>

                      <button
                        onClick={() => {
                          if (audioRef.current) {
                            audioRef.current.muted = !isMuted;
                            setIsMuted(!isMuted);
                          }
                        }}
                        className="p-1 rounded text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
                      >
                        {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Interactive Karaoke Cue List (Click to seek audio) */}
                  <div className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-1.5 bg-slate-50/50 dark:bg-[#12161e]/50">
                    <div className="flex items-center justify-between px-1 mb-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        Interactive Transcript ({cues.length} Cues &bull; Click any cue to test audio)
                      </span>
                      <label className="flex items-center gap-1.5 cursor-pointer text-[10px]">
                        <input
                          type="checkbox"
                          checked={autoScroll}
                          onChange={(e) => setAutoScroll(e.target.checked)}
                          className="accent-blue-600 rounded"
                        />
                        <span>Auto-scroll to active cue</span>
                      </label>
                    </div>

                    {cues.map((cue, idx) => {
                      const isActive = activeCueIndex === idx;
                      return (
                        <div
                          key={cue.id || idx}
                          ref={isActive ? activeCueRef : null}
                          onClick={() => seekCueAndPlay(cue)}
                          className={`p-2.5 rounded-xl border text-xs transition-all cursor-pointer flex items-center justify-between gap-3 ${
                            isActive
                              ? "bg-blue-50 dark:bg-blue-500/15 border-blue-500 shadow-sm ring-1 ring-blue-500/30"
                              : "bg-white dark:bg-[#181e28] hover:bg-slate-100/80 dark:hover:bg-slate-800/80 border-slate-200 dark:border-slate-800"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 flex-1 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                                isActive ? "bg-blue-600 text-white" : "bg-slate-100 dark:bg-[#1e2633] text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              {isActive ? <Play className="w-2.5 h-2.5 fill-current ml-0.5" /> : idx + 1}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className={`text-xs ${isActive ? "font-bold text-slate-900 dark:text-white" : "text-slate-800 dark:text-slate-100"}`}>
                                {cue.text}
                              </p>
                              <span className="text-[10px] font-mono text-slate-400">
                                {formatClock(cue.start)} → {formatClock(cue.end)} ({((cue.end - cue.start)).toFixed(1)}s)
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isActive && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-bold uppercase">
                                Speaking
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* ─── RAW .SRT CODE VIEW ─── */
                <div className="flex-1 p-4 bg-slate-50/40 dark:bg-[#12161e]/40 overflow-y-auto overscroll-contain">
                  <textarea
                    value={srtResult}
                    readOnly={retryingChunk !== null}
                    onChange={(e) => setSrtResult(e.target.value)}
                    className="w-full h-full bg-transparent text-xs font-mono text-slate-800 dark:text-slate-100 resize-none focus:outline-none leading-relaxed font-normal"
                  />
                </div>
              )
            ) : isProcessing ? (
              /* ─── CHUNK-BASED PIPELINE PROGRESS DASHBOARD ─── */
              <div className="h-full flex flex-col justify-between p-6 sm:p-7 bg-slate-950 text-white select-none overflow-y-auto overscroll-contain">
                {/* 1. Header with Model, File & Real Live Timing */}
                <div className="space-y-3 pb-3 border-b border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="relative flex items-center justify-center">
                        <span className="w-3 h-3 rounded-full bg-blue-400 animate-ping absolute" />
                        <span className="w-3 h-3 rounded-full bg-blue-500 relative" />
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-white tracking-wide">
                        {progressState.totalChunks > 1
                          ? `Chunked Transcription Active (${progressState.totalChunks} Chunks)`
                          : "AI Speech-to-Text Transcription Active"}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 border border-slate-700 text-blue-300 font-mono text-xs font-bold shadow-xs">
                        <Clock className="w-3 h-3" />
                        {progressState.elapsedSec.toFixed(1)}s elapsed
                      </span>
                    </div>
                  </div>

                  {/* Badges / Specs row */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-slate-300 border border-slate-800">
                      File: <b className="text-white">{selectedFile?.name || "audio.mp3"}</b> ({(selectedFile ? selectedFile.size / 1024 / 1024 : 0).toFixed(1)} MB)
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-blue-300 border border-slate-800 font-semibold">
                      Model: {ENGINE_LABELS[engine] || engine}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-emerald-300 border border-slate-800">
                      Total Audio: ~{Math.round(duration || 0)}s
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-violet-500/20 text-violet-300 border border-violet-500/30 font-semibold font-mono">
                      {progressState.totalChunks > 1 ? `${progressState.totalChunks} Chunks (Silence Cut)` : "Single Chunk"}
                    </span>
                  </div>

                  {/* 100% Real Progress Bar based on Chunks */}
                  <div className="space-y-1 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                      <span className="text-slate-300 font-medium">
                        {progressState.totalChunks > 1
                          ? `Progress: ${progressState.chunksList.filter((c) => c.status === "done").length} of ${progressState.totalChunks} chunks transcribed`
                          : progressState.stepDetail}
                      </span>
                      <span className="text-blue-400 font-bold text-xs">
                        {progressState.percent}%
                      </span>
                    </div>
                    <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-400 transition-all duration-300"
                        style={{
                          width: `${progressState.percent}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Visual Chunk-by-Chunk Real Status Grid */}
                <div className="py-4 flex-1 flex flex-col justify-center max-w-2xl mx-auto w-full space-y-3">
                  <div className="flex items-center justify-between text-xs px-1">
                    <span className="font-bold text-slate-300 uppercase tracking-wider text-[11px] font-mono">
                      {progressState.totalChunks > 1 ? "Audio Chunk Progress" : "Audio Stream Status"}
                    </span>
                    <span className="text-slate-400 text-[11px] font-mono">
                      Active: Chunk {progressState.currentChunkIndex || 1} / {progressState.totalChunks || 1}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
                    {progressState.chunksList && progressState.chunksList.length > 0 ? (
                      progressState.chunksList.map((ch) => {
                        const isDone = ch.status === "done";
                        const isProcessing = ch.status === "processing";
                        const isError = ch.status === "error";

                        return (
                          <div
                            key={ch.index}
                            className={`p-3 rounded-xl border transition-all ${
                              isDone
                                ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-200"
                                : isProcessing
                                ? "bg-blue-950/40 border-blue-500/60 text-blue-200 ring-1 ring-blue-500/40 shadow-xs"
                                : isError
                                ? "bg-rose-950/40 border-rose-500/50 text-rose-200"
                                : "bg-slate-900/40 border-slate-800/80 text-slate-400"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold ${
                                    isDone
                                      ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                                      : isProcessing
                                      ? "bg-blue-500/20 text-blue-300 border border-blue-500/40 animate-pulse"
                                      : "bg-slate-800 text-slate-400"
                                  }`}
                                >
                                  {isDone ? <Check className="w-3.5 h-3.5" /> : ch.index}
                                </span>
                                <div>
                                  <h4 className="text-xs font-bold text-white">
                                    Chunk #{ch.index}
                                  </h4>
                                  <p className="text-[10px] font-mono text-slate-400">
                                    {formatClock(ch.offsetSec)} → {formatClock(ch.offsetSec + ch.durationSec)} ({Math.round(ch.durationSec)}s)
                                  </p>
                                </div>
                              </div>

                              <div>
                                {isDone && (
                                  <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                                    {ch.cuesCount ? `${ch.cuesCount} cues` : <><Check className="w-2.5 h-2.5" />Done</>}
                                  </span>
                                )}
                                {isProcessing && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 font-bold animate-pulse">
                                    Transcribing...
                                  </span>
                                )}
                                {ch.status === "pending" && (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                                    Queued
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="col-span-2 p-4 rounded-xl bg-slate-900/50 border border-slate-800 text-center text-slate-400 text-xs">
                        {progressState.stepDetail || "Preparing audio stream..."}
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-slate-400 text-center pt-1 font-mono">
                    &bull; {progressState.stepDetail}
                  </p>
                </div>

                {/* 3. Live Sound Frequency Equalizer Animation */}
                <div className="pt-3 border-t border-slate-800 flex flex-col items-center gap-1.5">
                  <div className="flex items-center gap-1 h-5">
                    {[...Array(28)].map((_, i) => (
                      <span
                        key={i}
                        className="w-1 rounded-full bg-gradient-to-t from-blue-600 to-indigo-400 transition-all duration-75"
                        style={{
                          height: `${Math.max(3, Math.sin(i * 0.45 + progressState.elapsedSec * 7) * 12 + 6)}px`,
                          opacity: 0.85,
                        }}
                      />
                    ))}
                  </div>
                  <p className="text-[10px] text-slate-400 font-mono">
                    {ENGINE_LABELS[engine]}
                  </p>
                </div>
              </div>
            ) : (
              /* Empty State */
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 p-8">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 flex items-center justify-center mb-3">
                  <FileText className="w-7 h-7 stroke-[1.5] text-slate-400 dark:text-slate-500" />
                </div>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No subtitles generated yet</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                  Upload an audio file and click &ldquo;Generate Subtitles (.SRT)&rdquo;. The live preview
                  and audio sync player will activate here once subtitles are ready.
                </p>
              </div>
            )}
          </div>
        </div>

        {visibleChunks.length > 0 && (
          <section aria-label="Chunk review" className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181e28] p-5 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Chunk review</h3>
              <button
                type="button"
                disabled={isProcessing || retryingChunk !== null}
                onClick={() => setShowTimingIssues(true)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-blue-500/15 disabled:opacity-50 cursor-pointer"
              >
                Detect timing issues
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">Play a range from the original audio. Smart Retry steps temperature (0.2 → 0.4 → 0.6) so repeats don&apos;t return the same output. Use Retry range on a timing issue to re-transcribe just that spot (±1s).</p>
            {showTimingIssues && (
              <p role="status" className="text-xs text-slate-700 dark:text-slate-200">
                {timingIssues.length
                  ? `${timingIssues.length} timing issues · Captions ≥4s or gaps ≥5s. Gaps may be intentional pauses.`
                  : "No captions ≥4s or gaps ≥5s found."}
              </p>
            )}
            <div className="space-y-2 max-h-[32rem] overflow-y-auto overscroll-contain pr-1">
              {visibleChunks.map((chunk) => {
                const state = progressState.chunksList[chunk.index];
                const end = chunk.offsetSec + chunk.durationSec;
                const active = playingChunk?.index === chunk.index;
                const open = selectedChunk === chunk.index;
                const rangeCues = cues.filter((cue) => cue.start < end && cue.end > chunk.offsetSec);
                const issues = timingIssues.filter((issue) => issue.start < end && issue.end > chunk.offsetSec);
                const review = state?.review;
                return (
                  <div key={chunk.index} className={`rounded-2xl border p-3.5 space-y-2 ${active ? "border-blue-500 bg-blue-50/70 dark:bg-blue-500/10" : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12161e]"}`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="mr-auto">
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">Chunk {chunk.index + 1}{active && " · Playing"}</h4>
                        <p className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {formatClock(chunk.offsetSec)}–{formatClock(end)} · {rangeCues.length} cues
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`${active ? "Stop" : "Play"} chunk ${chunk.index + 1}`}
                        disabled={!audioUrl || !duration}
                        onClick={() => playChunk(chunk)}
                        className="flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#181e28] px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {active ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                        {active ? "Stop" : "Play"}
                      </button>
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setSelectedChunk(open ? null : chunk.index)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#181e28] px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Captions
                      </button>
                      <button
                        type="button"
                        aria-label={`Retry chunk ${chunk.index + 1}`}
                        disabled={isProcessing || retryingChunk !== null || fixingUrdu}
                        onClick={() => void retryChunk(chunk)}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#181e28] px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-blue-500/15 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw className={`h-3 w-3 ${retryingChunk === chunk.index && retryingIssueKey === null ? "animate-spin" : ""}`} />
                        {retryingChunk === chunk.index && retryingIssueKey === null ? "Retrying…" : "Retry"}
                      </button>
                    </div>
                    <div aria-live="polite" className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      {state?.status === "pending" && <p>Queued</p>}
                      {state?.status === "processing" && <p>Transcribing…</p>}
                      {state?.error && <p className="break-words text-rose-700 dark:text-rose-300">{state.error}</p>}
                      {state?.retryFeedback && <p className="font-semibold text-slate-900 dark:text-white">{state.retryFeedback}</p>}
                      {issues.map((issue, index) => {
                        const issueKey = `issue-${chunk.index}-${issue.kind}-${Math.round(issue.start * 1000)}-${Math.round(issue.end * 1000)}`;
                        const isRetryingThis = retryingIssueKey === issueKey;
                        return (
                          <div key={index} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-100/80 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-2.5 py-1.5 text-amber-900 dark:text-amber-200">
                            <span>
                              {issue.kind === "long" ? "Long caption" : "No captions"} · {formatClock(issue.start)}–{formatClock(issue.end)}
                            </span>
                            <button
                              type="button"
                              disabled={isProcessing || retryingChunk !== null || fixingUrdu}
                              onClick={() => void retryRange(chunk, issue.start, issue.end, issueKey)}
                              className="flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-[#181e28] px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-500/20 disabled:opacity-50 cursor-pointer"
                            >
                              <RefreshCw className={`h-2.5 w-2.5 ${isRetryingThis ? "animate-spin" : ""}`} />
                              {isRetryingThis ? "Retrying…" : "Retry range"}
                            </button>
                          </div>
                        );
                      })}
                      {!!(review?.gaps.length || review?.sparse) && (
                        <div className="space-y-1 rounded-lg bg-amber-100/80 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 px-2.5 py-1.5 text-amber-900 dark:text-amber-200">
                          {review?.sparse && <p>Very little subtitle text for the amount of active audio.</p>}
                          {review?.gaps.map(({ start, end: gapEnd }) => {
                            const absStart = chunk.offsetSec + start;
                            const absEnd = chunk.offsetSec + gapEnd;
                            const gapKey = `gap-${chunk.index}-${Math.round(absStart * 1000)}-${Math.round(absEnd * 1000)}`;
                            const isRetryingThis = retryingIssueKey === gapKey;
                            return (
                              <div key={start} className="flex flex-wrap items-center justify-between gap-2">
                                <span>Active audio without captions · {formatClock(absStart)}–{formatClock(absEnd)}</span>
                                <button
                                  type="button"
                                  disabled={isProcessing || retryingChunk !== null || fixingUrdu}
                                  onClick={() => void retryRange(chunk, absStart, absEnd, gapKey)}
                                  className="flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-500/40 bg-white dark:bg-[#181e28] px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-500/20 disabled:opacity-50 cursor-pointer"
                                >
                                  <RefreshCw className={`h-2.5 w-2.5 ${isRetryingThis ? "animate-spin" : ""}`} />
                                  {isRetryingThis ? "Retrying…" : "Retry range"}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    {(open || active) && (
                      rangeCues.length ? (
                        <ol aria-label={`Captions for chunk ${chunk.index + 1}`} className="max-h-44 overflow-auto space-y-1 text-xs">
                          {rangeCues.map((cue) => (
                            <li key={cue.id} className={`rounded-lg px-2.5 py-1 ${active && currentCue?.id === cue.id ? "bg-blue-100 dark:bg-blue-500/20 font-semibold text-blue-950 dark:text-blue-100" : "bg-white dark:bg-[#181e28] text-slate-700 dark:text-slate-200"}`}>
                              <span className="mr-2 font-mono text-[10px]">{formatClock(cue.start)}–{formatClock(cue.end)}</span>
                              {cue.text}
                            </li>
                          ))}
                        </ol>
                      ) : <p className="text-xs text-slate-600 dark:text-slate-300">No captions in this range.</p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Dedicated Next Step Pipeline Action Card */}
        {srtResult && onSendToSrtCleaner && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-emerald-50/70 to-teal-50/70 dark:from-emerald-500/15 dark:via-[#181e28] dark:to-[#181e28] border border-emerald-300/80 dark:border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-200/80 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-300 font-mono">
                  Next Step
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Step 5: {numberedTitle(ft, "srt-cleaner")}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Subtitles ready. Polish formatting, create 1–3 word short-form captions, or fix spelling in SRT Cleaner.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => onSendToSrtCleaner(srtResult, selectedFile, initialSourceLabel || "Transcribe tab", contextScript, srtLinkId || initialLinkId)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer shadow-sm"
              >
                <Scissors className="w-4 h-4" />
                <span>Proceed to {numberedTitle(ft, "srt-cleaner")}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  </div>
  );
}
