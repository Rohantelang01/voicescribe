"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Upload,
  Merge,
  FileAudio,
  ArrowUp,
  ArrowDown,
  Trash2,
  Download,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Sliders,
  Sparkles,
  FileText,
} from "lucide-react";
import { PipelineVoiceoverPart, dataUrlToFile } from "@/lib/pipeline-store";
import { saveAudioToQueue, saveTextToQueue, renameAudioInQueue } from "@/lib/audio-storage";
import { PersonaConfig } from "@/lib/personas";
import {
  createLinkId,
  generateStructuredName,
  replaceExtension,
  sanitizeFileBaseName,
  stripFileExtension,
} from "@/lib/file-naming";
import { numberedTitle, useFeatureTitles } from "@/lib/feature-titles";
import StudioAudioPlayer from "@/components/ui/StudioAudioPlayer";
import InlineRename from "@/components/ui/InlineRename";

interface AudioFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
}

interface AudioMergerTabProps {
  initialVoiceoverParts?: PipelineVoiceoverPart[];
  activePersona?: PersonaConfig;
  onSendToCleaner?: (file: File, filename?: string, linkId?: string) => void;
  onSendToTranscribe?: (file: File, filename?: string, scriptText?: string, linkId?: string) => void;
}

export default function AudioMergerTab({
  initialVoiceoverParts = [],
  activePersona,
  onSendToCleaner,
  onSendToTranscribe,
}: AudioMergerTabProps) {
  const ft = useFeatureTitles();
  const [fileList, setFileList] = useState<AudioFileItem[]>([]);
  const [outputFormat, setOutputFormat] = useState("mp3");
  const [bitrate, setBitrate] = useState(320);
  const [normalize, setNormalize] = useState(true);

  const [isProcessing, setIsProcessing] = useState(false);
  const [mergedResult, setMergedResult] = useState<{
    audioDataUrl: string;
    durationSeconds: number;
    sizeBytes: number;
    filename: string;
    filesMergedCount: number;
    vaultId?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Auto-populate from Voiceover Studio if parts passed
  useEffect(() => {
    if (initialVoiceoverParts && initialVoiceoverParts.length > 0) {
      const items: AudioFileItem[] = initialVoiceoverParts.map((p) => {
        const cleanTitle = sanitizeFileBaseName(p.title, `part-${p.partNumber}`);
        const file = dataUrlToFile(p.dataUrl, `${cleanTitle}.wav`);
        return {
          id: p.id,
          file,
          name: file.name,
          size: file.size,
        };
      });
      setFileList(items);
    }
  }, [initialVoiceoverParts]);

  // Keep merged result synced if renamed from Asset Vault
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ kind: "audio" | "srt"; id: string; name: string }>).detail;
      if (!detail || detail.kind !== "audio") return;
      setMergedResult((prev) =>
        prev && prev.vaultId === detail.id
          ? { ...prev, filename: replaceExtension(prev.filename, detail.name, outputFormat) }
          : prev
      );
    };
    window.addEventListener("vault-item-renamed", handler);
    return () => window.removeEventListener("vault-item-renamed", handler);
  }, [outputFormat]);

  // Clear merged result if deleted or cleared in Asset Vault
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ all: boolean; id?: string }>).detail;
      if (!detail) return;
      if (detail.all) {
        setMergedResult(null);
      } else if (detail.id) {
        setMergedResult((prev) => (prev && prev.vaultId === detail.id ? null : prev));
      }
    };
    window.addEventListener("vault-audio-deleted", handler);
    return () => window.removeEventListener("vault-audio-deleted", handler);
  }, []);

  const handleAddFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newItems: AudioFileItem[] = Array.from(e.target.files).map((f) => ({
        id: `file_${Date.now()}_${Math.random()}`,
        file: f,
        name: f.name,
        size: f.size,
      }));
      setFileList((prev) => [...prev, ...newItems]);
      setMergedResult(null);
      setError(null);
    }
  };

  const moveItem = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= fileList.length) return;

    const copy = [...fileList];
    const temp = copy[index];
    copy[index] = copy[targetIndex];
    copy[targetIndex] = temp;
    setFileList(copy);
  };

  const removeItem = (id: string) => {
    setFileList((prev) => prev.filter((item) => item.id !== id));
  };

  const handleMerge = async () => {
    if (fileList.length < 2) {
      setError("Please add at least 2 audio files to merge.");
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("filesCount", fileList.length.toString());
      formData.append("outputFormat", outputFormat);
      formData.append("bitrate", bitrate.toString());
      formData.append("normalize", normalize.toString());

      fileList.forEach((item, idx) => {
        formData.append(`file_${idx}`, item.file);
      });

      const res = await fetch("/api/merge-audio", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Merging failed");
      }

      const mergedBaseName = generateStructuredName({
        stage: "merger",
        persona: activePersona,
        sourceFilename: fileList[0]?.name,
      });
      const mergedFilename = `${mergedBaseName}.${outputFormat}`;
      const vaultId = `audio_merger_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      setMergedResult({
        ...data,
        filename: mergedFilename,
        vaultId,
      });

      const mergedLinkId =
        initialVoiceoverParts.length > 0 && initialVoiceoverParts[0].linkId
          ? initialVoiceoverParts.length === 1
            ? initialVoiceoverParts[0].linkId
            : createLinkId()
          : undefined;

      try {
        await saveAudioToQueue({
          id: vaultId,
          name: mergedBaseName,
          sourceTab: "merger",
          durationSeconds: data.durationSeconds,
          sizeBytes: data.sizeBytes,
          dataUrl: data.audioDataUrl,
          format: outputFormat,
          linkId: mergedLinkId,
        });
        const combinedText = initialVoiceoverParts
          .map((p) => (p.text || "").trim())
          .filter(Boolean)
          .join("\n\n");
        if (combinedText && mergedLinkId && initialVoiceoverParts.length > 1) {
          const txtBaseName = generateStructuredName({ stage: "txt", persona: activePersona });
          await saveTextToQueue({
            id: `txt_merger_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: txtBaseName,
            sourceTab: "studio",
            textContent: combinedText,
            filename: `${txtBaseName}.txt`,
            linkId: mergedLinkId,
          });
        }
      } catch (err) {
        console.warn("Failed to save merged audio to IndexedDB:", err);
      }
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred during merge");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:space-y-4">
      {/* Header */}
      <div className="shrink-0 p-5 rounded-2xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Audio Track Merger</h2>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 font-semibold">
              Seamless Concat
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Merge multiple audio files seamlessly without drift or gaps. Reorder tracks
            and export as lossless WAV or high-bitrate MP3.
          </p>
        </div>
      </div>

      {initialVoiceoverParts && initialVoiceoverParts.length > 0 && fileList.length > 0 && (
        <div className="shrink-0 p-3.5 rounded-xl bg-amber-500/10 border border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
            <span className="font-semibold">
              🔗 Connected Pipeline: {fileList.length} audio parts auto-loaded from Step 1 Voiceover Studio!
            </span>
          </div>
          <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">Ready to sequence &amp; merge</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:flex-1 lg:min-h-0">
        {/* Left Column: Track List & Reordering */}
        <div className="lg:col-span-7 space-y-4 min-w-0 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Tracks to Merge ({fileList.length})
            </span>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#181e28] hover:bg-slate-50 dark:hover:bg-[#1e2633] text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 shadow-2xs transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-amber-600" />
              <span>Add Audio Files</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="audio/*,.mp3,.wav,.m4a,.aac"
              onChange={handleAddFiles}
              className="hidden"
            />
          </div>

          {fileList.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="p-12 border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-amber-500 rounded-2xl bg-slate-50/70 dark:bg-[#141922] hover:bg-amber-50/20 flex flex-col items-center justify-center text-center cursor-pointer transition-colors shadow-2xs"
            >
              <FileAudio className="w-10 h-10 text-slate-300 mb-2" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Click to add audio files</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Select multiple files at once</p>
            </div>
          ) : (
            <div className="space-y-2">
              {fileList.map((item, index) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-2xs flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden flex-1 min-w-0">
                    <span className="w-5 h-5 rounded-md bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold flex items-center justify-center text-[11px] shrink-0">
                      {index + 1}
                    </span>
                    <InlineRename
                      value={stripFileExtension(item.name)}
                      extension={item.name.match(/(\.[^/.]+)$/)?.[1] || ""}
                      size="xs"
                      className="flex-1 min-w-0"
                      onRename={(newBase) => {
                        const nextName = replaceExtension(item.name, newBase);
                        const renamedFile = new File([item.file], nextName, { type: item.file.type });
                        setFileList((prev) =>
                          prev.map((x) =>
                            x.id === item.id ? { ...x, name: nextName, file: renamedFile } : x
                          )
                        );
                      }}
                    />
                    <span className="text-[11px] text-slate-400 shrink-0">
                      ({(item.size / 1024 / 1024).toFixed(2)} MB)
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => moveItem(index, "up")}
                      disabled={index === 0}
                      className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 disabled:opacity-30 cursor-pointer"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => moveItem(index, "down")}
                      disabled={index === fileList.length - 1}
                      className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 disabled:opacity-30 cursor-pointer"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="p-1.5 rounded-md hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Settings & Output */}
        <div className="lg:col-span-5 space-y-4 min-w-0 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1.5">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-2xs space-y-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Sliders className="w-4 h-4 text-amber-600" />
              <span>Merge Output Settings</span>
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">Output Format</label>
              <select
                value={outputFormat}
                onChange={(e) => setOutputFormat(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#12161e] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium focus:outline-none focus:border-amber-500"
              >
                <option value="mp3">Mastered MP3</option>
                <option value="wav">Lossless WAV (PCM)</option>
              </select>
            </div>

            {outputFormat === "mp3" && (
              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">MP3 Bitrate</label>
                <select
                  value={bitrate}
                  onChange={(e) => setBitrate(parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#12161e] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium focus:outline-none focus:border-amber-500"
                >
                  <option value={192}>192 kbps (Standard)</option>
                  <option value={320}>320 kbps (High Quality)</option>
                </select>
              </div>
            )}

            <label className="flex items-center gap-2 cursor-pointer pt-1 text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={normalize}
                onChange={(e) => setNormalize(e.target.checked)}
                className="accent-amber-600"
              />
              <span className="font-medium">Harmonize Track Loudness (-14 LUFS)</span>
            </label>

            <button
              onClick={handleMerge}
              disabled={isProcessing || fileList.length < 2}
              className="w-full py-2.5 rounded-lg font-bold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 transition-colors shadow-sm shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer mt-2"
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Merging with FFmpeg...</span>
                </>
              ) : (
                <>
                  <Merge className="w-4 h-4" />
                  <span>Merge {fileList.length} Tracks</span>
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

          {/* Merged Result */}
          {mergedResult && (
            <div className="p-5 rounded-2xl bg-white dark:bg-[#181e28] border border-emerald-300 dark:border-emerald-500/40 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 flex items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0 shadow-2xs">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">Merged Audio Ready</h4>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-bold">
                        {fileList.length} Tracks Combined
                      </span>
                    </div>
                    <div className="mt-1">
                      <InlineRename
                        value={stripFileExtension(mergedResult.filename)}
                        extension={mergedResult.filename.endsWith(".wav") ? ".wav" : ".mp3"}
                        size="sm"
                        onRename={async (newName) => {
                          const nextFilename = replaceExtension(mergedResult.filename, newName, outputFormat);
                          setMergedResult((prev) =>
                            prev ? { ...prev, filename: nextFilename } : prev
                          );
                          if (mergedResult.vaultId) {
                            await renameAudioInQueue(mergedResult.vaultId, newName);
                          }
                        }}
                      />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Duration: <b className="text-slate-800 dark:text-slate-100">{Math.round(mergedResult.durationSeconds)}s</b> &bull; Size:{" "}
                      <b className="text-slate-800 dark:text-slate-100">{(mergedResult.sizeBytes / 1024 / 1024).toFixed(2)} MB</b>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={mergedResult.audioDataUrl}
                    download={mergedResult.filename}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#181e28] hover:bg-slate-50 dark:hover:bg-[#1e2633] text-slate-800 dark:text-slate-100 text-xs font-semibold border border-slate-300 dark:border-slate-700 transition-colors shadow-2xs cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                    <span>Download Merged Audio</span>
                  </a>
                </div>
              </div>

              <StudioAudioPlayer
                src={mergedResult.audioDataUrl}
                title={mergedResult.filename}
                downloadFilename={mergedResult.filename}
              />

              {/* Dedicated Next Step Pipeline Action Card */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-amber-500/10 via-amber-50 to-orange-50 border border-amber-300/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 dark:text-amber-200 font-mono">
                      NEXT PIPELINE STEP
                    </span>
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Step 3: {numberedTitle(ft, "cleaner")}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Clean room noise, trim pause gaps, and master vocal frequencies for background music (BGM) coexistence.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onSendToCleaner && (
                    <button
                      onClick={() =>
                        onSendToCleaner(
                          dataUrlToFile(mergedResult.audioDataUrl, mergedResult.filename),
                          mergedResult.filename,
                          initialVoiceoverParts.length === 1 ? initialVoiceoverParts[0].linkId : undefined
                        )
                      }
                      className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-all shadow-sm shadow-amber-500/20 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Proceed to Step 3: {numberedTitle(ft, "cleaner")} ➔</span>
                    </button>
                  )}

                  {onSendToTranscribe && (
                    <button
                      onClick={() =>
                        onSendToTranscribe(
                          dataUrlToFile(mergedResult.audioDataUrl, mergedResult.filename),
                          mergedResult.filename,
                          initialVoiceoverParts.map((p) => p.text || "").filter(Boolean).join("\n\n") || undefined,
                          initialVoiceoverParts.length === 1 ? initialVoiceoverParts[0].linkId : undefined
                        )
                      }
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#181e28] hover:bg-slate-50 dark:hover:bg-[#1e2633] text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-300 dark:border-slate-700 transition-colors shadow-2xs cursor-pointer"
                      title="Skip Cleaner and jump directly to Subtitles"
                    >
                      <span>Skip to Step 4 ➔</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
