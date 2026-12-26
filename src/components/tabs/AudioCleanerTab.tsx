"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  FileAudio,
  Sparkles,
  Download,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  SlidersHorizontal,
  Volume2,
  FileText,
  Zap,
  Mic,
  Film,
  Wand2,
  Wind,
  Radio,
  Scissors,
  Play,
  Square,
  RotateCcw,
  History,
} from "lucide-react";
import { trimAudioFile, formatTrimTime } from "@/lib/audio-trim";
import { dataUrlToFile } from "@/lib/pipeline-store";
import { numberedTitle, useFeatureTitles } from "@/lib/feature-titles";
import {
  saveAudioToQueue,
  getLatestAudioByTab,
  renameAudioInQueue,
} from "@/lib/audio-storage";
import { PersonaConfig } from "@/lib/personas";
import {
  generateStructuredName,
  replaceExtension,
  stripFileExtension,
} from "@/lib/file-naming";
import StudioAudioPlayer from "@/components/ui/StudioAudioPlayer";
import InlineRename from "@/components/ui/InlineRename";
import { SILENCE_CUT_MODES, type SilenceCutMode, type SilenceTrim } from "@/lib/silence-trim";
import { VOICE_EFFECTS, getVoiceEffect } from "@/lib/voice-effects";

const VOICE_EFFECT_GROUPS = Array.from(new Set(VOICE_EFFECTS.map(({ group }) => group)));
const VOICE_EFFECT_SHORTCUTS = ["high", "high-room", "lo-fi", "cinema-voice", "robot", "stereo-wide"];

export interface AudioCleanerPreset {
  id: string;
  name: string;
  tagline: string;
  badge: string;
  description: string;
  bassBoost: number;
  midCut: number;
  presenceBoost: number;
  airBoost: number;
  compression: "none" | "mild" | "heavy";
  deesser: boolean;
  denoise: "none" | "mild" | "aggressive";
  highpass: boolean;
  dynaudnorm: boolean;
  loudnorm: "youtube_14" | "podcast_16" | "none";
  silenceTrim: SilenceTrim;
  resample48k: boolean;
}

export const CLEANER_PRESETS: AudioCleanerPreset[] = [
  {
    id: "reels_fast",
    name: "Reels Viral",
    tagline: "Punchy • Fast cuts",
    badge: "Viral Hero",
    description: "High-energy voice that cuts through loud BGM and SFX on phone speakers. Gated silence removal cuts all pauses >180ms down to 80ms with punchy VCA broadcast compression.",
    bassBoost: 1.5,
    midCut: -3.5,
    presenceBoost: 5.0,
    airBoost: 3.0,
    compression: "heavy",
    deesser: true,
    denoise: "none",
    highpass: true,
    dynaudnorm: false,
    loudnorm: "youtube_14",
    silenceTrim: "fast",
    resample48k: true,
  },
  {
    id: "podcast_warm",
    name: "Podcast Host",
    tagline: "Rich radio warmth",
    badge: "Deep Warmth",
    description: "Rich proximity chest warmth (+4.5dB @ 130Hz) and mud scoop. Smooth optical leveling with natural pauses 100% preserved. Sits in front of subtle acoustic BGM.",
    bassBoost: 4.5,
    midCut: -3.0,
    presenceBoost: 3.0,
    airBoost: 1.5,
    compression: "mild",
    deesser: true,
    denoise: "none",
    highpass: true,
    dynaudnorm: false,
    loudnorm: "podcast_16",
    silenceTrim: "none",
    resample48k: true,
  },
  {
    id: "documentary",
    name: "Documentary",
    tagline: "Cinematic realism",
    badge: "Cinema Master",
    description: "Open, majestic cinematic voice. Sub-70Hz rumble cut leaves room for orchestral BGM and sub-impact SFX. Silky 11kHz sheen with natural dramatic pauses.",
    bassBoost: 2.5,
    midCut: -2.0,
    presenceBoost: 2.5,
    airBoost: 4.0,
    compression: "none",
    deesser: true,
    denoise: "none",
    highpass: true,
    dynaudnorm: true,
    loudnorm: "youtube_14",
    silenceTrim: "moderate",
    resample48k: true,
  },
  {
    id: "crystal_clear",
    name: "AI Natural",
    tagline: "Removes harshness",
    badge: "De-Robotics",
    description: "Removes synthetic metallic edge and sibilance from Gemini / Kokoro / ElevenLabs TTS. Infuses organic human chest warmth (+3dB @ 160Hz) for natural delivery.",
    bassBoost: 3.0,
    midCut: -2.5,
    presenceBoost: 0.5,
    airBoost: 0.5,
    compression: "mild",
    deesser: true,
    denoise: "none",
    highpass: true,
    dynaudnorm: false,
    loudnorm: "youtube_14",
    silenceTrim: "moderate",
    resample48k: true,
  },
  {
    id: "raw_mic",
    name: "Mic Restorer",
    tagline: "Noise & room fix",
    badge: "Room Denoiser",
    description: "95Hz rumble cut + FFT background hiss remover + downward room gate. Turns phone and unpadded room recordings into clear, usable audio that won't buzz under BGM.",
    bassBoost: 1.0,
    midCut: -3.0,
    presenceBoost: 3.5,
    airBoost: 1.5,
    compression: "mild",
    deesser: true,
    denoise: "mild",
    highpass: true,
    dynaudnorm: false,
    loudnorm: "youtube_14",
    silenceTrim: "moderate",
    resample48k: true,
  },
  {
    id: "normal_silence",
    name: "Fast Cut",
    tagline: "Pure + silence trim",
    badge: "Pure Pacing",
    description: "100% original voice tone preserved with zero EQ coloration. Downward gate + rapid silence cutter removes all dead gaps (>180ms to 80ms) for punchy retention.",
    bassBoost: 0,
    midCut: 0,
    presenceBoost: 0,
    airBoost: 0,
    compression: "none",
    deesser: false,
    denoise: "none",
    highpass: false,
    dynaudnorm: false,
    loudnorm: "none",
    silenceTrim: "fast",
    resample48k: true,
  },
  {
    id: "normal_raw",
    name: "Raw Audio",
    tagline: "Zero filters",
    badge: "Zero Filters",
    description: "Zero processing. Keeps the original file completely untouched as-is without EQ, compression, or silence cuts.",
    bassBoost: 0,
    midCut: 0,
    presenceBoost: 0,
    airBoost: 0,
    compression: "none",
    deesser: false,
    denoise: "none",
    highpass: false,
    dynaudnorm: false,
    loudnorm: "none",
    silenceTrim: "none",
    resample48k: true,
  },
];

function renderPresetIcon(id: string) {
  switch (id) {
    case "reels_fast":
      return <Zap className="w-4 h-4" />;
    case "podcast_warm":
      return <Mic className="w-4 h-4" />;
    case "documentary":
      return <Film className="w-4 h-4" />;
    case "crystal_clear":
      return <Sparkles className="w-4 h-4" />;
    case "raw_mic":
      return <Wind className="w-4 h-4" />;
    case "normal_silence":
      return <Scissors className="w-4 h-4" />;
    default:
      return <Radio className="w-4 h-4" />;
  }
}

interface AudioCleanerTabProps {
  initialFile?: File | null;
  initialSourceLabel?: string | null;
  initialLinkId?: string | null;
  activePersona?: PersonaConfig;
  onSendToTranscribe?: (file: File, filename?: string, scriptText?: string, linkId?: string) => void;
  onOpenHistory?: () => void;
}

export default function AudioCleanerTab({
  initialFile,
  initialSourceLabel,
  initialLinkId,
  activePersona,
  onSendToTranscribe,
  onOpenHistory,
}: AudioCleanerTabProps) {
  const ft = useFeatureTitles();
  const [selectedFile, setSelectedFile] = useState<File | null>(initialFile || null);

  // Active Preset ID (Default: Reels & Shorts Viral Punch)
  const [activePresetId, setActivePresetId] = useState<string>("reels_fast");

  // DSP Parameters (Default: Reels Viral Punch)
  const [bassBoost, setBassBoost] = useState<number>(1.5);
  const [midCut, setMidCut] = useState<number>(-3.5);
  const [presenceBoost, setPresenceBoost] = useState<number>(5.0);
  const [airBoost, setAirBoost] = useState<number>(3.0);
  const [compression, setCompression] = useState<"none" | "mild" | "heavy">("heavy");
  const [deesser, setDeesser] = useState<boolean>(true);
  const [denoise, setDenoise] = useState<"none" | "mild" | "aggressive">("none");
  const [highpass, setHighpass] = useState<boolean>(true);
  const [dynaudnorm, setDynaudnorm] = useState<boolean>(false);
  const [loudnorm, setLoudnorm] = useState<"youtube_14" | "podcast_16" | "none">("youtube_14");
  const [silenceMode, setSilenceMode] = useState<SilenceCutMode>("fast");
  const [silenceEnabled, setSilenceEnabled] = useState(true);
  const silenceTrim = silenceEnabled ? silenceMode : "none";
  const selectedSilenceMode = SILENCE_CUT_MODES.find(({ id }) => id === silenceMode);
  const [resample48k, setResample48k] = useState<boolean>(true);

  // Output settings
  const [outputFormat, setOutputFormat] = useState<string>("mp3");
  const [bitrate, setBitrate] = useState<number>(320);
  const [voiceEffectId, setVoiceEffectId] = useState("");
  const [voiceEffectIntensity, setVoiceEffectIntensity] = useState(100);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [effectPreview, setEffectPreview] = useState<{ file: File; settings: string; url: string } | null>(null);
  const selectedVoiceEffect = getVoiceEffect(voiceEffectId);

  // UI state
  const [settingsTab, setSettingsTab] = useState<"basic" | "trim" | "fx" | "advanced">("basic");
  const [isProcessing, setIsProcessing] = useState(false);

  // Manual Audio Trimmer state (non-destructive, client-side WAV slice)
  const [originalFileBackup, setOriginalFileBackup] = useState<File | null>(null);
  const [trimSourceUrl, setTrimSourceUrl] = useState<string | null>(null);
  const [trimDuration, setTrimDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [isTrimming, setIsTrimming] = useState(false);
  const [isPlayingSelection, setIsPlayingSelection] = useState(false);
  const trimAudioRef = useRef<HTMLAudioElement | null>(null);
  const trimTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setTrimSourceUrl(null);
      setTrimDuration(0);
      setTrimStart(0);
      setTrimEnd(0);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setTrimSourceUrl(url);
    const probe = new Audio();
    probe.preload = "metadata";
    probe.src = url;
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setTrimDuration(probe.duration);
        setTrimStart(0);
        setTrimEnd(probe.duration);
      }
    };
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  const stopTrimPreview = () => {
    if (trimTimerRef.current) {
      window.clearInterval(trimTimerRef.current);
      trimTimerRef.current = null;
    }
    if (trimAudioRef.current) {
      trimAudioRef.current.pause();
    }
    setIsPlayingSelection(false);
  };

  const handleToggleTrimPreview = () => {
    if (isPlayingSelection) {
      stopTrimPreview();
      return;
    }
    const el = trimAudioRef.current;
    if (!el || !trimSourceUrl || trimEnd <= trimStart) return;
    el.currentTime = trimStart;
    void el.play();
    setIsPlayingSelection(true);
    trimTimerRef.current = window.setInterval(() => {
      if (!trimAudioRef.current || trimAudioRef.current.currentTime >= trimEnd) {
        stopTrimPreview();
      }
    }, 60);
  };

  const handleApplyTrim = async () => {
    if (!selectedFile || trimEnd <= trimStart + 0.05) return;
    stopTrimPreview();
    setIsTrimming(true);
    setError(null);
    try {
      if (!originalFileBackup) setOriginalFileBackup(selectedFile);
      const result = await trimAudioFile(selectedFile, trimStart, trimEnd);
      setSelectedFile(result.file);
      URL.revokeObjectURL(result.blobUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to trim audio");
    } finally {
      setIsTrimming(false);
    }
  };

  const handleRestoreOriginal = () => {
    if (!originalFileBackup) return;
    stopTrimPreview();
    setSelectedFile(originalFileBackup);
    setOriginalFileBackup(null);
  };
  const [cleanedResult, setCleanedResult] = useState<{
    audioDataUrl: string;
    durationSeconds: number;
    originalSizeBytes: number;
    cleanedSizeBytes: number;
    filename: string;
    filtersApplied: string[];
    format?: string;
    presetUsed?: string;
    vaultId?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Restore latest cleaned audio from IndexedDB on page load/refresh
  useEffect(() => {
    async function restoreCachedAudio() {
      if (!initialFile && !cleanedResult) {
        const cached = await getLatestAudioByTab("cleaner");
        if (cached) {
          setCleanedResult({
            audioDataUrl: cached.dataUrl,
            durationSeconds: cached.durationSeconds,
            originalSizeBytes: cached.sizeBytes,
            cleanedSizeBytes: cached.sizeBytes,
            filename: `${cached.name}.${cached.format}`,
            format: cached.format,
            filtersApplied: ["Restored from local session storage (IndexedDB)"],
            presetUsed: cached.presetUsed,
            vaultId: cached.id,
          });
        }
      }
    }
    restoreCachedAudio();
  }, [initialFile]);

  // Keep cleaned result synced if renamed from Asset Vault
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ kind: "audio" | "srt"; id: string; name: string }>).detail;
      if (!detail || detail.kind !== "audio") return;
      setCleanedResult((prev) =>
        prev && prev.vaultId === detail.id
          ? {
              ...prev,
              filename: replaceExtension(prev.filename, detail.name, prev.format || outputFormat),
            }
          : prev
      );
    };
    window.addEventListener("vault-item-renamed", handler);
    return () => window.removeEventListener("vault-item-renamed", handler);
  }, [outputFormat]);

  // Clear cleaned result if deleted or cleared in Asset Vault
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ all: boolean; id?: string }>).detail;
      if (!detail) return;
      if (detail.all) {
        setCleanedResult(null);
      } else if (detail.id) {
        setCleanedResult((prev) => (prev && prev.vaultId === detail.id ? null : prev));
      }
    };
    window.addEventListener("vault-audio-deleted", handler);
    return () => window.removeEventListener("vault-audio-deleted", handler);
  }, []);

  // Apply initial preset values
  const applyPreset = (preset: AudioCleanerPreset) => {
    setActivePresetId(preset.id);
    setBassBoost(preset.bassBoost);
    setMidCut(preset.midCut);
    setPresenceBoost(preset.presenceBoost);
    setAirBoost(preset.airBoost);
    setCompression(preset.compression);
    setDeesser(preset.deesser);
    setDenoise(preset.denoise);
    setHighpass(preset.highpass);
    setDynaudnorm(preset.dynaudnorm);
    setLoudnorm(preset.loudnorm);
    setSilenceEnabled(preset.silenceTrim !== "none");
    if (preset.silenceTrim !== "none") setSilenceMode(preset.silenceTrim);
    setResample48k(preset.resample48k);
  };

  useEffect(() => {
    if (initialFile) {
      setSelectedFile(initialFile);
    }
  }, [initialFile]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setError(null);
    }
  };

  const markCustom = () => {
    if (activePresetId !== "custom") {
      setActivePresetId("custom");
    }
  };

  const cleaningSettings = {
    preset: activePresetId,
    bassBoost: String(bassBoost),
    midCut: String(midCut),
    presenceBoost: String(presenceBoost),
    airBoost: String(airBoost),
    compression,
    deesser: String(deesser),
    denoise,
    highpass: String(highpass),
    dynaudnorm: String(dynaudnorm),
    loudnorm,
    silenceTrim,
    resample48k: String(resample48k),
    outputFormat,
    bitrate: String(bitrate),
    voiceEffect: voiceEffectId,
    voiceEffectIntensity: String(voiceEffectIntensity),
  };
  const settingsKey = JSON.stringify(cleaningSettings);
  const currentPreview = effectPreview?.file === selectedFile && effectPreview.settings === settingsKey
    ? effectPreview.url : undefined;

  const cleaningForm = (file: File) => {
    const form = new FormData();
    form.append("audio", file);
    for (const [name, value] of Object.entries(cleaningSettings)) form.append(name, value);
    return form;
  };

  const previewVoiceEffect = async () => {
    if (!selectedFile || !selectedVoiceEffect || !voiceEffectIntensity || isPreviewing || isProcessing) return;
    setIsPreviewing(true);
    setEffectPreview(null);
    setError(null);
    try {
      const body = cleaningForm(selectedFile);
      body.append("preview", "true");
      const response = await fetch("/api/clean-audio", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Preview failed");
      setEffectPreview({ file: selectedFile, settings: settingsKey, url: result.audioDataUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed");
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleEnhanceAudio = async () => {
    if (!selectedFile) {
      setError("Please select an audio file first.");
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const formData = cleaningForm(selectedFile);
      const res = await fetch("/api/clean-audio", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to enhance audio");
      }

      const cleanBaseName = generateStructuredName({
        stage: "clean",
        persona: activePersona,
        sourceFilename: selectedFile?.name,
      });
      const ext = data.format || outputFormat;
      const cleanFilename = `${cleanBaseName}.${ext}`;
      const vaultId = `audio_clean_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      setCleanedResult({
        ...data,
        filename: cleanFilename,
        vaultId,
      });

      // Save to IndexedDB Queue (Max 20 Audio Items FIFO)
      try {
        await saveAudioToQueue({
          id: vaultId,
          name: cleanBaseName,
          sourceTab: "cleaner",
          durationSeconds: data.durationSeconds,
          sizeBytes: data.cleanedSizeBytes,
          dataUrl: data.audioDataUrl,
          format: ext,
          presetUsed: activePresetId,
          linkId: initialLinkId || undefined,
        });
      } catch (storageErr) {
        console.warn("Failed to persist in IndexedDB:", storageErr);
      }
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
    } finally {
      setIsProcessing(false);
    }
  };

  const activePreset = CLEANER_PRESETS.find((p) => p.id === activePresetId);

  return (
    <div className="space-y-5 xl:h-full xl:min-h-0 xl:flex xl:flex-col xl:space-y-4">
      {/* Compact Header */}
      <div className="shrink-0 px-5 py-4 rounded-3xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
              Audio Cleaner
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Pick a profile, adjust if needed, and enhance.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedFile && initialSourceLabel && (
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-700 dark:text-blue-300">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              From {initialSourceLabel}
            </span>
          )}
          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#12161e] hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <History className="w-4 h-4 text-blue-500" />
              <span>History</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Sound Profiles — Compact Square Icon Tiles (All 7 in one row on desktop) */}
      <div className="shrink-0 bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-sm space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Sound Profile
          </h3>
          <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
            {activePresetId === "custom" ? "Custom" : activePreset?.name}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2">
          {CLEANER_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                title={preset.description}
                className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-center text-center gap-1.5 min-h-[84px] ${
                  isSelected
                    ? "bg-blue-500/12 dark:bg-blue-600/20 border-blue-500 ring-1 ring-blue-500/30"
                    : "bg-slate-50 dark:bg-[#12161e] hover:border-slate-400 dark:hover:border-slate-600 border-slate-200 dark:border-slate-800"
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isSelected
                      ? "bg-blue-600 text-white"
                      : "bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                  }`}
                >
                  {renderPresetIcon(preset.id)}
                </span>
                <span className="text-xs font-bold text-slate-900 dark:text-white leading-tight line-clamp-1">
                  {preset.name}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight line-clamp-1">
                  {preset.tagline}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Workspace (independent scrollable columns on desktop) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start xl:items-stretch xl:flex-1 xl:min-h-0">
        {/* LEFT COLUMN (Upload + Settings) */}
        <div className="xl:col-span-7 space-y-4 min-w-0 xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain xl:pr-1.5">
          {/* 1. Compact Dropzone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-3.5 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 rounded-2xl bg-white dark:bg-[#181e28] flex items-center gap-3.5 cursor-pointer transition-colors shadow-sm"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <FileAudio className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              {selectedFile ? (
                <>
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
                    {trimDuration > 0 ? ` • ${formatTrimTime(trimDuration)}` : ""} • Click to replace
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    Drop or click to upload audio
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    MP3, WAV, M4A, AAC, FLAC
                  </p>
                </>
              )}
            </div>
            <span className="hidden sm:inline-flex px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#12161e] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
              {selectedFile ? "Change" : "Browse"}
            </span>
          </div>

          {/* 3. Clean 4-Tab Settings Card (Basic | Trim | Voice FX | Advanced) */}
          <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <div className="flex items-center bg-slate-100 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 rounded-xl p-1 gap-1 overflow-x-auto scrollbar-none">
                {(
                  [
                    { id: "basic", label: "Basic" },
                    { id: "trim", label: originalFileBackup ? "Trim • Cut" : "Trim" },
                    { id: "fx", label: selectedVoiceEffect ? "Voice FX • On" : "Voice FX" },
                    { id: "advanced", label: "Advanced" },
                  ] as const
                ).map((t) => {
                  const active = settingsTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSettingsTab(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        active
                          ? "bg-blue-600 text-white shadow-sm"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400">
                {outputFormat.toUpperCase()} {outputFormat === "mp3" ? `${bitrate}k` : "48kHz"}
              </span>
            </div>

            {/* TRIM / CUTTER TAB (instant client-side lossless WAV slice) */}
            {settingsTab === "trim" && (
              <div className="space-y-3.5">
                {trimSourceUrl && (
                  <audio ref={trimAudioRef} src={trimSourceUrl} className="hidden" />
                )}

                {!selectedFile || trimDuration <= 0 ? (
                  <div className="p-6 rounded-2xl bg-slate-50 dark:bg-[#12161e] border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500 dark:text-slate-400">
                    Upload an audio file above to trim start and end points.
                  </div>
                ) : (
                  <>
                    {/* Visual Kept Region Timeline */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <span>Start: <strong className="text-blue-600 dark:text-blue-400 font-mono">{formatTrimTime(trimStart)}</strong></span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Keep: <strong className="text-emerald-600 dark:text-emerald-400 font-mono">{formatTrimTime(Math.max(0, trimEnd - trimStart))}</strong> / {formatTrimTime(trimDuration)}
                        </span>
                        <span>End: <strong className="text-blue-600 dark:text-blue-400 font-mono">{formatTrimTime(trimEnd)}</strong></span>
                      </div>
                      <div className="relative h-8 rounded-xl bg-slate-200 dark:bg-[#12161e] border border-slate-300 dark:border-slate-700 overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 bg-blue-500/25 border-x-2 border-blue-500"
                          style={{
                            left: `${(trimStart / trimDuration) * 100}%`,
                            width: `${Math.max(1, ((trimEnd - trimStart) / trimDuration) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Dual Start / End Sliders */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700 dark:text-slate-200">Start Point</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setTrimStart((s) => Math.max(0, Number((s - 0.5).toFixed(2))))}
                              className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold cursor-pointer"
                            >
                              -0.5s
                            </button>
                            <button
                              type="button"
                              onClick={() => setTrimStart((s) => Math.min(trimEnd - 0.1, Number((s + 0.5).toFixed(2))))}
                              className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold cursor-pointer"
                            >
                              +0.5s
                            </button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.1, trimEnd - 0.1)}
                          step={0.05}
                          value={trimStart}
                          onChange={(e) => setTrimStart(parseFloat(e.target.value))}
                          className="w-full accent-blue-600"
                        />
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-700 dark:text-slate-200">End Point</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setTrimEnd((s) => Math.max(trimStart + 0.1, Number((s - 0.5).toFixed(2))))}
                              className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold cursor-pointer"
                            >
                              -0.5s
                            </button>
                            <button
                              type="button"
                              onClick={() => setTrimEnd((s) => Math.min(trimDuration, Number((s + 0.5).toFixed(2))))}
                              className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold cursor-pointer"
                            >
                              +0.5s
                            </button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={Math.min(trimDuration, trimStart + 0.1)}
                          max={trimDuration}
                          step={0.05}
                          value={trimEnd}
                          onChange={(e) => setTrimEnd(parseFloat(e.target.value))}
                          className="w-full accent-blue-600"
                        />
                      </div>
                    </div>

                    {/* Action Row */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleTrimPreview}
                        className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-bold cursor-pointer"
                      >
                        {isPlayingSelection ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {isPlayingSelection ? "Stop" : "Play Selection"}
                      </button>

                      <button
                        type="button"
                        onClick={handleApplyTrim}
                        disabled={isTrimming || (trimStart <= 0.01 && trimEnd >= trimDuration - 0.01)}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                      >
                        <Scissors className="w-3.5 h-3.5" />
                        {isTrimming ? "Cutting..." : "Apply Cut"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTrimStart(0);
                          setTrimEnd(trimDuration);
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Reset
                      </button>

                      {originalFileBackup && (
                        <button
                          type="button"
                          onClick={handleRestoreOriginal}
                          className="ml-auto flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-bold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restore Original
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* BASIC TAB */}
            {settingsTab === "basic" && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={silenceEnabled}
                      onChange={(e) => {
                        setSilenceEnabled(e.target.checked);
                        markCustom();
                      }}
                      className="accent-blue-600 w-4 h-4"
                    />
                    <Zap className="w-4 h-4 text-amber-500" />
                    <span>Trim Silence</span>
                  </label>
                  <select
                    aria-label="Silence Cut mode"
                    value={silenceMode}
                    disabled={!silenceEnabled}
                    onChange={(e) => {
                      setSilenceMode(e.target.value as SilenceCutMode);
                      markCustom();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 outline-none disabled:opacity-40"
                  >
                    {SILENCE_CUT_MODES.map(({ id, label }) => (
                      <option key={id} value={id}>{label}</option>
                    ))}
                  </select>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={compression !== "none"}
                      onChange={(e) => {
                        setCompression(e.target.checked ? "mild" : "none");
                        markCustom();
                      }}
                      className="accent-blue-600 w-4 h-4"
                    />
                    <Volume2 className="w-4 h-4 text-blue-500" />
                    <span>Voice Leveling</span>
                  </label>

                  {compression !== "none" ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => { setCompression("mild"); markCustom(); }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                          compression === "mild"
                            ? "bg-blue-600 text-white"
                            : "bg-white dark:bg-[#181e28] text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
                        }`}
                      >
                        Smooth
                      </button>
                      <button
                        type="button"
                        onClick={() => { setCompression("heavy"); markCustom(); }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                          compression === "heavy"
                            ? "bg-blue-600 text-white"
                            : "bg-white dark:bg-[#181e28] text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
                        }`}
                      >
                        Punchy
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">Off</span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Format
                    </label>
                    <select
                      value={outputFormat}
                      onChange={(e) => setOutputFormat(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 outline-none"
                    >
                      <option value="mp3">MP3</option>
                      <option value="wav">WAV (Lossless)</option>
                    </select>
                  </div>
                  {outputFormat === "mp3" && (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                        Bitrate
                      </label>
                      <select
                        value={bitrate}
                        onChange={(e) => setBitrate(parseInt(e.target.value, 10))}
                        className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 outline-none"
                      >
                        <option value={320}>320 kbps</option>
                        <option value={256}>256 kbps</option>
                        <option value={192}>192 kbps</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* VOICE FX TAB */}
            {settingsTab === "fx" && (
              <div className="space-y-3.5">
                <div className="flex flex-wrap gap-2">
                  {VOICE_EFFECT_SHORTCUTS.map((id) => {
                    const effect = getVoiceEffect(id);
                    const active = voiceEffectId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setVoiceEffectId(active ? "" : id)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all ${
                          active
                            ? "bg-purple-600 border-purple-500 text-white"
                            : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#12161e] text-slate-800 dark:text-slate-200 hover:border-purple-400"
                        }`}
                      >
                        {effect?.label}
                      </button>
                    );
                  })}
                </div>

                <select
                  id="voice-effect"
                  value={voiceEffectId}
                  onChange={(event) => setVoiceEffectId(event.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#12161e] px-3 py-2.5 text-sm text-slate-800 dark:text-slate-100 outline-none"
                >
                  <option value="">No voice effect</option>
                  {VOICE_EFFECT_GROUPS.map((group) => (
                    <optgroup label={group} key={group}>
                      {VOICE_EFFECTS.filter((effect) => effect.group === group).map(({ id, label }) => (
                        <option key={id} value={id}>{label}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                {selectedVoiceEffect && (
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex min-w-32 flex-1 flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Intensity: {voiceEffectIntensity}%
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          value={voiceEffectIntensity}
                          onChange={(event) => setVoiceEffectIntensity(Number(event.target.value))}
                          className="accent-purple-600"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void previewVoiceEffect()}
                        disabled={!selectedFile || !voiceEffectIntensity || isPreviewing || isProcessing}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#222937] px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                      >
                        {isPreviewing ? "Preparing..." : "Preview 8s"}
                      </button>
                    </div>
                    {currentPreview && (
                      <audio controls aria-label="Voice effect preview" src={currentPreview} className="h-9 w-full" />
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ADVANCED DSP TAB */}
            {settingsTab === "advanced" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-300 mb-1">
                      <span>Warmth (140Hz)</span>
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        {bassBoost > 0 ? "+" : ""}{bassBoost} dB
                      </span>
                    </div>
                    <input type="range" min="-4" max="8" step="0.5" value={bassBoost} onChange={(e) => { setBassBoost(parseFloat(e.target.value)); markCustom(); }} className="w-full accent-blue-600" />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-300 mb-1">
                      <span>De-Box (380Hz)</span>
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        {midCut > 0 ? "+" : ""}{midCut} dB
                      </span>
                    </div>
                    <input type="range" min="-6" max="2" step="0.5" value={midCut} onChange={(e) => { setMidCut(parseFloat(e.target.value)); markCustom(); }} className="w-full accent-blue-600" />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-300 mb-1">
                      <span>Presence (3.3kHz)</span>
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        {presenceBoost > 0 ? "+" : ""}{presenceBoost} dB
                      </span>
                    </div>
                    <input type="range" min="-4" max="8" step="0.5" value={presenceBoost} onChange={(e) => { setPresenceBoost(parseFloat(e.target.value)); markCustom(); }} className="w-full accent-blue-600" />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-300 mb-1">
                      <span>Air (11kHz)</span>
                      <span className="font-bold text-blue-600 dark:text-blue-400">
                        {airBoost > 0 ? "+" : ""}{airBoost} dB
                      </span>
                    </div>
                    <input type="range" min="-4" max="7" step="0.5" value={airBoost} onChange={(e) => { setAirBoost(parseFloat(e.target.value)); markCustom(); }} className="w-full accent-blue-600" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/70 text-xs">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Leveling</label>
                    <select
                      value={dynaudnorm ? "dynamic" : compression}
                      onChange={(e) => {
                        if (e.target.value === "dynamic") {
                          setDynaudnorm(true);
                          setCompression("none");
                        } else {
                          setDynaudnorm(false);
                          setCompression(e.target.value as "none" | "mild" | "heavy");
                        }
                        markCustom();
                      }}
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    >
                      <option value="none">Linear</option>
                      <option value="mild">Mild</option>
                      <option value="heavy">Punchy</option>
                      <option value="dynamic">Dynamic</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Loudness</label>
                    <select
                      value={loudnorm}
                      onChange={(e) => { setLoudnorm(e.target.value as "youtube_14" | "podcast_16" | "none"); markCustom(); }}
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    >
                      <option value="youtube_14">-14 LUFS</option>
                      <option value="podcast_16">-16 LUFS</option>
                      <option value="none">Off</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 font-semibold mb-1">Denoise</label>
                    <select
                      value={denoise}
                      onChange={(e) => { setDenoise(e.target.value as "none" | "mild" | "aggressive"); markCustom(); }}
                      className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
                    >
                      <option value="none">None</option>
                      <option value="mild">Mild</option>
                      <option value="aggressive">Aggressive</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 pt-2 text-xs text-slate-700 dark:text-slate-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={deesser} onChange={(e) => { setDeesser(e.target.checked); markCustom(); }} className="accent-blue-600" />
                    <span>De-Esser</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={highpass} onChange={(e) => { setHighpass(e.target.checked); markCustom(); }} className="accent-blue-600" />
                    <span>80Hz High-Pass</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={resample48k} onChange={(e) => { setResample48k(e.target.checked); markCustom(); }} className="accent-blue-600" />
                    <span>48kHz Resample</span>
                  </label>
                </div>
              </div>
            )}

            {/* Primary Action Button */}
            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                onClick={handleEnhanceAudio}
                disabled={isProcessing || isPreviewing || !selectedFile}
                className="w-full py-3 rounded-2xl text-sm font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-45 text-white shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Enhancing Audio...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Enhance Audio</span>
                  </>
                )}
              </button>

              {error && (
                <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (Clean Output & Next Step) */}
        <div className="xl:col-span-5 space-y-4 min-w-0 xl:min-h-0 xl:overflow-y-auto xl:overscroll-contain xl:pr-1.5">
          {/* Compact Summary Strip */}
          <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-4 shadow-sm flex flex-wrap gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold">
              {activePresetId === "custom" ? "Custom" : activePreset?.name}
            </span>
            <span className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#12161e] text-slate-700 dark:text-slate-300 font-medium">
              Silence: {silenceEnabled ? selectedSilenceMode?.label : "Off"}
            </span>
            {loudnorm !== "none" && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium">
                {loudnorm === "podcast_16" ? "-16" : "-14"} LUFS
              </span>
            )}
            {selectedVoiceEffect && (
              <span className="px-2.5 py-1 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300 font-medium">
                FX: {selectedVoiceEffect.label}
              </span>
            )}
          </div>

          {cleanedResult ? (
            <div className="p-5 rounded-3xl bg-white dark:bg-[#181e28] border border-emerald-500/40 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-300 shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      Mastered Audio Ready
                    </h4>
                    <div className="mt-1">
                      <InlineRename
                        value={stripFileExtension(cleanedResult.filename)}
                        extension={`.${cleanedResult.format || outputFormat}`}
                        size="sm"
                        onRename={async (newName) => {
                          const nextFilename = replaceExtension(
                            cleanedResult.filename,
                            newName,
                            cleanedResult.format || outputFormat
                          );
                          setCleanedResult((prev) =>
                            prev ? { ...prev, filename: nextFilename } : prev
                          );
                          if (cleanedResult.vaultId) {
                            await renameAudioInQueue(cleanedResult.vaultId, newName);
                          }
                        }}
                      />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {Math.round(cleanedResult.durationSeconds)}s •{" "}
                      {(cleanedResult.format || outputFormat).toUpperCase()}
                    </p>
                  </div>
                </div>
              </div>

              <StudioAudioPlayer
                src={cleanedResult.audioDataUrl}
                title={cleanedResult.filename}
                downloadFilename={cleanedResult.filename}
              />

              <div className="flex flex-wrap gap-2">
                <a
                  href={cleanedResult.audioDataUrl}
                  download={cleanedResult.filename}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-bold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download
                </a>

                {onSendToTranscribe && (
                  <button
                    type="button"
                    onClick={() =>
                      onSendToTranscribe(
                        dataUrlToFile(cleanedResult.audioDataUrl, cleanedResult.filename),
                        cleanedResult.filename,
                        undefined,
                        initialLinkId || undefined
                      )
                    }
                    className="flex-1 flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    <span>{numberedTitle(ft, "transcribe")} →</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="p-10 border border-dashed border-slate-300 dark:border-slate-700 rounded-3xl bg-white/60 dark:bg-[#181e28]/60 flex flex-col items-center justify-center text-center min-h-[260px]">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-[#12161e] flex items-center justify-center mb-3 text-slate-400">
                <SlidersHorizontal className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Output preview
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-[220px]">
                Upload audio and click Enhance Audio to play and export.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
