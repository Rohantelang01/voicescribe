"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  FolderArchive,
  FileAudio,
  FileText,
  AlignLeft,
  Link2,
  X,
  Play,
  Pause,
  Trash2,
  Download,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import {
  StoredAudioItem,
  StoredSrtItem,
  StoredTextItem,
  getAudioQueue,
  getSrtQueue,
  getTextQueue,
  renameAudioInQueue,
  renameSrtInQueue,
  renameTextInQueue,
  deleteAudioFromQueue,
  deleteSrtFromQueue,
  deleteTextFromQueue,
  clearAudioQueue,
  clearSrtQueue,
  clearTextQueue,
  MAX_AUDIO_LIMIT,
  MAX_SRT_LIMIT,
  MAX_TEXT_LIMIT,
} from "@/lib/audio-storage";
import { numberedTitle, useFeatureTitles } from "@/lib/feature-titles";
import InlineRename from "@/components/ui/InlineRename";

interface LeftSidebarVaultProps {
  onLoadAudioToTab?: (item: StoredAudioItem, targetTab: string) => void;
  onLoadSrtToTab?: (item: StoredSrtItem, targetTab: string) => void;
  onLoadTextToTab?: (item: StoredTextItem, targetTab: string) => void;
  currentActiveTab?: string;
}

const SOURCE_LABELS: Record<string, string> = {
  studio: "Studio",
  merger: "Merger",
  cleaner: "Cleaner",
  transcribe: "Audio→SRT",
  "audio-to-srt": "Audio→SRT",
  "srt-cleaner": "SRT Clean",
  manual: "Manual",
};

const STYLE_LABELS: Record<string, string> = {
  auto: "Auto",
  manual: "Manual",
  devanagari: "Pure Hindi",
  roman: "Roman",
  english: "English",
  hinglish: "Hinglish",
  "translate-en": "→EN",
  "translate-hi": "→HI",
  clean: "Cleaned",
  captions: "Captions",
  custom: "Custom",
};

function formatVaultDate(ts: number): string {
  if (!ts) return "";
  try {
    const d = new Date(ts);
    const today = new Date();
    const sameDay = d.toDateString() === today.toDateString();
    const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    if (sameDay) return `aaj ${time}`;
    return `${d.toLocaleDateString([], { day: "numeric", month: "short" })} ${time}`;
  } catch {
    return "";
  }
}

function formatBytes(n: number): string {
  if (!n || isNaN(n)) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default function LeftSidebarVault({
  onLoadAudioToTab,
  onLoadSrtToTab,
  onLoadTextToTab,
}: LeftSidebarVaultProps) {
  const ft = useFeatureTitles();
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [vaultTab, setVaultTab] = useState<"audio" | "srt" | "text">("audio");
  const [audioList, setAudioList] = useState<StoredAudioItem[]>([]);
  const [srtList, setSrtList] = useState<StoredSrtItem[]>([]);
  const [textList, setTextList] = useState<StoredTextItem[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedTextId, setExpandedTextId] = useState<string | null>(null);
  const [activeLinkFilter, setActiveLinkFilter] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const vaultAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setIsOpen(false);
    }
  }, []);

  const closeOnMobile = () => {
    if (typeof window !== "undefined" && window.innerWidth < 768) setIsOpen(false);
  };

  const refreshVault = async () => {
    setIsRefreshing(true);
    try {
      const [audiosRes, srtsRes, textsRes] = await Promise.allSettled([
        getAudioQueue(),
        getSrtQueue(),
        getTextQueue(),
      ]);
      if (audiosRes.status === "fulfilled") {
        setAudioList(audiosRes.value);
      } else {
        console.warn("Failed to get audio queue:", audiosRes.reason);
      }
      if (srtsRes.status === "fulfilled") {
        setSrtList(srtsRes.value);
      } else {
        console.warn("Failed to get srt queue:", srtsRes.reason);
      }
      if (textsRes.status === "fulfilled") {
        setTextList(textsRes.value);
      } else {
        console.warn("Failed to get text queue:", textsRes.reason);
      }
    } catch (e) {
      console.warn("Failed to refresh asset vault:", e);
    } finally {
      setTimeout(() => setIsRefreshing(false), 300);
    }
  };

  useEffect(() => {
    refreshVault();

    const handleStorageUpdate = () => {
      refreshVault();
    };

    window.addEventListener("vault-storage-updated", handleStorageUpdate);
    return () => {
      window.removeEventListener("vault-storage-updated", handleStorageUpdate);
    };
  }, []);

  const handleTogglePlay = (item: StoredAudioItem) => {
    if (playingAudioId === item.id) {
      vaultAudioRef.current?.pause();
      setPlayingAudioId(null);
    } else if (vaultAudioRef.current) {
      vaultAudioRef.current.src = item.dataUrl;
      vaultAudioRef.current.play().then(() => {
        setPlayingAudioId(item.id);
      }).catch((e) => console.warn("Vault play error:", e));
    }
  };

  const handleDeleteAudio = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (playingAudioId === id) {
      vaultAudioRef.current?.pause();
      setPlayingAudioId(null);
    }
    await deleteAudioFromQueue(id);
    await refreshVault();
  };

  const handleDeleteSrt = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteSrtFromQueue(id);
    await refreshVault();
  };

  const handleDeleteText = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteTextFromQueue(id);
    await refreshVault();
  };

  const handleCopy = (id: string, content: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const formatSeconds = (sec: number) => {
    if (!sec || isNaN(sec)) return "00:00";
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // Presence map for every linkId across Audio / SRT / Text
  const getLinkPresence = (linkId?: string) => {
    if (!linkId) return { hasAudio: false, hasSrt: false, hasText: false };
    return {
      hasAudio: audioList.some((a) => a.linkId === linkId),
      hasSrt: srtList.some((s) => s.linkId === linkId),
      hasText: textList.some((t) => t.linkId === linkId),
    };
  };

  const renderLinkBadge = (linkId?: string) => {
    if (!linkId) return null;
    const { hasAudio, hasSrt, hasText } = getLinkPresence(linkId);
    const isActive = activeLinkFilter === linkId;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setActiveLinkFilter((prev) => (prev === linkId ? null : linkId));
        }}
        title={isActive ? "Clear linked bundle filter" : `Show all items linked to ${linkId} (Audio / SRT / Text)`}
        className={`mt-1 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9.5px] font-mono font-semibold cursor-pointer transition-colors ${
          isActive
            ? "bg-indigo-600 text-white border-indigo-700"
            : "bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100"
        }`}
      >
        <Link2 className="w-2.5 h-2.5 shrink-0" />
        <span>{linkId}</span>
        <span className="inline-flex items-center gap-0.5 ml-0.5 text-[8.5px] font-sans font-bold">
          <span className={hasAudio ? (isActive ? "text-amber-300" : "text-amber-600") : "opacity-30"}>A</span>
          <span className={hasSrt ? (isActive ? "text-sky-300" : "text-blue-600") : "opacity-30"}>S</span>
          <span className={hasText ? (isActive ? "text-emerald-300" : "text-emerald-600") : "opacity-30"}>T</span>
        </span>
      </button>
    );
  };

  const renderAudioCard = (item: StoredAudioItem) => {
    const isPlaying = playingAudioId === item.id;
    return (
      <div
        key={item.id}
        className={`p-2.5 rounded-xl border text-xs transition-all flex flex-col gap-2 ${
          isPlaying
            ? "bg-amber-50/70 dark:bg-amber-500/10 border-amber-400 shadow-2xs ring-1 ring-amber-400"
            : "bg-white dark:bg-[#181e28] hover:bg-slate-50 dark:hover:bg-[#1e2633] border-slate-200 dark:border-slate-800"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <InlineRename
              value={item.name}
              extension={`.${item.format || "mp3"}`}
              prefixIcon={<FileAudio className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
              size="xs"
              onRename={async (newName) => {
                await renameAudioInQueue(item.id, newName);
                await refreshVault();
              }}
            />
            <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {formatSeconds(item.durationSeconds)}
              </span>
              <span>&bull;</span>
              <span>{formatBytes(item.sizeBytes)}</span>
              <span>&bull;</span>
              <span className="px-1.5 py-0.2 rounded font-semibold bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                {SOURCE_LABELS[item.sourceTab] || item.sourceTab}
              </span>
            </div>
            <div className="text-[9.5px] text-slate-400 mt-0.5">
              Audio file • {formatVaultDate(item.createdAt)}
            </div>
            {renderLinkBadge(item.linkId)}
          </div>

          <button
            onClick={() => handleTogglePlay(item)}
            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${
              isPlaying
                ? "bg-amber-500 text-slate-950 font-bold"
                : "bg-slate-100 dark:bg-[#1e2633] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
            }`}
            title={isPlaying ? "Pause" : "Play Preview"}
          >
            {isPlaying ? <Pause className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 ml-0.5 fill-current" />}
          </button>
        </div>

        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800/70 text-[10px]">
          <div className="flex items-center gap-1">
            {onLoadAudioToTab && (
              <>
                <button
                  onClick={() => { onLoadAudioToTab(item, "cleaner"); closeOnMobile(); }}
                  className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer border border-amber-200 dark:border-amber-500/30"
                  title={`Send to ${ft.cleaner}`}
                >
                  ➔ Cleaner
                </button>
                <button
                  onClick={() => { onLoadAudioToTab(item, "transcribe"); closeOnMobile(); }}
                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1e2633] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                  title={`Send to ${ft.transcribe}`}
                >
                  ➔ SRT
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            <a
              href={item.dataUrl}
              download={`${item.name}.${item.format || "mp3"}`}
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              title="Download audio"
            >
              <Download className="w-3 h-3" />
            </a>
            <button
              onClick={(e) => handleDeleteAudio(item.id, e)}
              className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
              title="Delete from Vault"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderSrtCard = (item: StoredSrtItem) => {
    const isCopied = copiedId === item.id;
    return (
      <div
        key={item.id}
        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181e28] hover:bg-slate-50 dark:hover:bg-[#1e2633] text-xs transition-all flex flex-col gap-2"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <InlineRename
              value={item.name}
              extension=".srt"
              prefixIcon={<FileText className="w-3.5 h-3.5 text-blue-500 shrink-0" />}
              size="xs"
              onRename={async (newName) => {
                await renameSrtInQueue(item.id, newName);
                await refreshVault();
              }}
            />
            <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              <span className="font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/10 px-1.5 py-0.2 rounded border border-blue-200 dark:border-blue-500/30">
                {item.cuesCount} Cues
              </span>
              {item.scriptStyle && (
                <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-[#1e2633] text-slate-600 dark:text-slate-300 font-medium">
                  {STYLE_LABELS[item.scriptStyle] || item.scriptStyle}
                </span>
              )}
              <span className="px-1.5 py-0.2 rounded font-semibold bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                {SOURCE_LABELS[item.sourceTab] || item.sourceTab}
              </span>
            </div>
            <div className="text-[9.5px] text-slate-400 mt-0.5">
              Subtitle file • {formatVaultDate(item.createdAt)}
            </div>
            {renderLinkBadge(item.linkId)}
          </div>

          <button
            onClick={(e) => handleCopy(item.id, item.srtContent, e)}
            className="p-1 rounded bg-slate-100 dark:bg-[#1e2633] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            title="Copy full SRT content"
          >
            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800/70 text-[10px]">
          <div className="flex items-center gap-1">
            {onLoadSrtToTab && (
              <>
                <button
                  onClick={() => { onLoadSrtToTab(item, "transcribe"); closeOnMobile(); }}
                  className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer border border-amber-200 dark:border-amber-500/30"
                  title="Open in Live Sync Preview"
                >
                  ➔ Preview
                </button>
                <button
                  onClick={() => { onLoadSrtToTab(item, "srt-cleaner"); closeOnMobile(); }}
                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1e2633] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                  title={`Send to ${numberedTitle(ft, "srt-cleaner")}`}
                >
                  ➔ 5. Cleaner
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            <a
              href={`data:text/plain;charset=utf-8,${encodeURIComponent(item.srtContent)}`}
              download={item.filename || `${item.name}.srt`}
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              title="Download .SRT file"
            >
              <Download className="w-3 h-3" />
            </a>
            <button
              onClick={(e) => handleDeleteSrt(item.id, e)}
              className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
              title="Delete subtitle"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderTextCard = (item: StoredTextItem) => {
    const isCopied = copiedId === item.id;
    const isExpanded = expandedTextId === item.id;
    const hasMore = item.textContent.length > 120;
    return (
      <div
        key={item.id}
        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181e28] hover:bg-slate-50 dark:hover:bg-[#1e2633] text-xs transition-all flex flex-col gap-2"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <InlineRename
              value={item.name}
              extension=".txt"
              prefixIcon={<AlignLeft className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
              size="xs"
              onRename={async (newName) => {
                await renameTextInQueue(item.id, newName);
                await refreshVault();
              }}
            />
            <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
              <span className="font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-200 dark:border-emerald-500/30">
                {item.wordCount} words
              </span>
              <span>&bull;</span>
              <span>{item.charCount} chars</span>
              <span>&bull;</span>
              <span className="px-1.5 py-0.2 rounded font-semibold bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                {SOURCE_LABELS[item.sourceTab] || item.sourceTab}
              </span>
            </div>
            <div className="text-[9.5px] text-slate-400 mt-0.5">
              Voiceline text • {formatVaultDate(item.createdAt)}
            </div>
            {renderLinkBadge(item.linkId)}
          </div>

          <button
            onClick={(e) => handleCopy(item.id, item.textContent, e)}
            className="p-1 rounded bg-slate-100 dark:bg-[#1e2633] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            title="Copy full voiceline text"
          >
            {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="rounded-lg bg-slate-50 dark:bg-[#12161e] border border-slate-100 dark:border-slate-800/70 px-2 py-1.5 text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
          <p className={isExpanded ? "max-h-48 overflow-y-auto" : "line-clamp-2"}>
            {item.textContent}
          </p>
          {hasMore && (
            <button
              type="button"
              onClick={() => setExpandedTextId(isExpanded ? null : item.id)}
              className="mt-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
            >
              {isExpanded ? "Show less" : "Show full text"}
            </button>
          )}
        </div>

        <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800/70 text-[10px]">
          <div className="flex items-center gap-1">
            {onLoadTextToTab && (
              <>
                <button
                  onClick={() => { onLoadTextToTab(item, "studio"); closeOnMobile(); }}
                  className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 font-semibold cursor-pointer border border-emerald-200 dark:border-emerald-500/30"
                  title="Load text into Studio input box"
                >
                  ➔ Studio
                </button>
                <button
                  onClick={() => { onLoadTextToTab(item, "srt-cleaner"); closeOnMobile(); }}
                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1e2633] hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                  title="Send as script context to SRT Cleaner"
                >
                  ➔ Script
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            <a
              href={`data:text/plain;charset=utf-8,${encodeURIComponent(item.textContent)}`}
              download={item.filename || `${item.name}.txt`}
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              title="Download .TXT file"
            >
              <Download className="w-3 h-3" />
            </a>
            <button
              onClick={(e) => handleDeleteText(item.id, e)}
              className="p-1 rounded text-slate-400 hover:text-rose-600 cursor-pointer"
              title="Delete voiceline text"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  const linkedAudios = activeLinkFilter ? audioList.filter((a) => a.linkId === activeLinkFilter) : [];
  const linkedSrts = activeLinkFilter ? srtList.filter((s) => s.linkId === activeLinkFilter) : [];
  const linkedTexts = activeLinkFilter ? textList.filter((t) => t.linkId === activeLinkFilter) : [];
  const totalSaved = audioList.length + srtList.length + textList.length;

  return (
    <>
      <audio
        ref={vaultAudioRef}
        onEnded={() => setPlayingAudioId(null)}
        className="hidden"
      />

      <aside
        className={`shrink-0 select-none transition-all duration-300 ease-in-out flex-col border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181e28] shadow-xs z-50 md:z-20 min-h-0 ${
          isOpen
            ? "flex fixed md:static top-0 md:top-auto left-0 h-dvh md:h-full w-[88vw] max-w-sm md:w-[328px] border-r"
            : "hidden md:flex md:h-full md:w-14 md:border-r"
        }`}
      >
        {/* Sidebar Header */}
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-[#12161e]/80">
          {isOpen ? (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <FolderArchive className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                  <span>Asset Vault</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Saved locally • Linked by ID
                </p>
              </div>
            </div>
          ) : (
            <div
              onClick={() => setIsOpen(true)}
              className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center cursor-pointer shadow-sm"
              title="Open Asset Vault"
            >
              <FolderArchive className="w-4 h-4" />
            </div>
          )}

          <div className="flex items-center gap-1">
            {isOpen && (
              <button
                onClick={() => refreshVault()}
                className={`p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/60 transition-colors cursor-pointer ${
                  isRefreshing ? "animate-spin text-amber-600" : ""
                }`}
                title="Refresh Asset Vault"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-200/60 transition-colors cursor-pointer"
              title={isOpen ? "Collapse Vault" : "Expand Vault"}
            >
              {isOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {isOpen ? (
          <div className="flex-1 flex flex-col overflow-hidden min-h-0">
            {/* Vault Tabs: Audios | SRTs | Texts */}
            <div className="grid grid-cols-3 p-2 gap-1.5 border-b border-slate-100 dark:border-slate-800/70 bg-slate-50/50 dark:bg-[#12161e]/50 text-xs font-bold">
              <button
                onClick={() => { setVaultTab("audio"); setActiveLinkFilter(null); }}
                className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  vaultTab === "audio" && !activeLinkFilter
                    ? "bg-white dark:bg-[#181e28] text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-slate-700"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <FileAudio className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Audio</span>
                <span className="text-[10px] font-mono px-1.5 rounded-full bg-slate-100 dark:bg-[#1e2633] text-slate-600 dark:text-slate-300">
                  {audioList.length}
                </span>
              </button>

              <button
                onClick={() => { setVaultTab("srt"); setActiveLinkFilter(null); }}
                className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  vaultTab === "srt" && !activeLinkFilter
                    ? "bg-white dark:bg-[#181e28] text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-slate-700"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <span>SRT</span>
                <span className="text-[10px] font-mono px-1.5 rounded-full bg-slate-100 dark:bg-[#1e2633] text-slate-600 dark:text-slate-300">
                  {srtList.length}
                </span>
              </button>

              <button
                onClick={() => { setVaultTab("text"); setActiveLinkFilter(null); }}
                className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  vaultTab === "text" && !activeLinkFilter
                    ? "bg-white dark:bg-[#181e28] text-slate-900 dark:text-white shadow-sm border border-slate-200 dark:border-slate-700"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <AlignLeft className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Text</span>
                <span className="text-[10px] font-mono px-1.5 rounded-full bg-slate-100 dark:bg-[#1e2633] text-slate-600 dark:text-slate-300">
                  {textList.length}
                </span>
              </button>
            </div>

            {/* Active Linked Bundle Filter Bar */}
            {activeLinkFilter && (
              <div className="px-2.5 py-1.5 bg-indigo-50 dark:bg-indigo-500/10 border-b border-indigo-200 dark:border-indigo-500/30 flex items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1.5 font-semibold text-indigo-900 dark:text-indigo-200 min-w-0 truncate">
                  <Link2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span className="font-mono">{activeLinkFilter}</span>
                  <span className="text-[10px] font-normal text-indigo-700 dark:text-indigo-300">
                    ({linkedAudios.length + linkedSrts.length + linkedTexts.length} linked)
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveLinkFilter(null)}
                  className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 bg-white dark:bg-[#181e28] border border-indigo-200 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-[10px] font-semibold cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  Clear
                </button>
              </div>
            )}

            {/* List Body */}
            <div className="flex-1 overflow-y-auto min-h-0 p-3 space-y-2.5 overscroll-contain">
              {activeLinkFilter ? (
                /* ─── LINKED BUNDLE VIEW (ALL 3 TYPES TOGETHER) ─── */
                <div className="space-y-2">
                  {linkedTexts.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                        Voiceline Text ({linkedTexts.length})
                      </p>
                      {linkedTexts.map(renderTextCard)}
                    </div>
                  )}
                  {linkedAudios.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                        Audios ({linkedAudios.length})
                      </p>
                      {linkedAudios.map(renderAudioCard)}
                    </div>
                  )}
                  {linkedSrts.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                        Subtitles ({linkedSrts.length})
                      </p>
                      {linkedSrts.map(renderSrtCard)}
                    </div>
                  )}
                  {linkedAudios.length === 0 && linkedSrts.length === 0 && linkedTexts.length === 0 && (
                    <div className="py-10 px-4 text-center text-xs text-slate-400">
                      No linked items left for <span className="font-mono">{activeLinkFilter}</span>.
                    </div>
                  )}
                </div>
              ) : vaultTab === "audio" ? (
                audioList.length === 0 ? (
                  <div className="py-12 px-4 text-center text-xs text-slate-400 space-y-2">
                    <FileAudio className="w-8 h-8 mx-auto text-slate-300 opacity-60" />
                    <p className="font-semibold text-slate-600 dark:text-slate-300">No Audios Saved Yet</p>
                    <p className="text-[11px] text-slate-400">
                      Generated voiceovers and cleaned audios will automatically appear here.
                    </p>
                  </div>
                ) : (
                  audioList.map(renderAudioCard)
                )
              ) : vaultTab === "srt" ? (
                srtList.length === 0 ? (
                  <div className="py-12 px-4 text-center text-xs text-slate-400 space-y-2">
                    <FileText className="w-8 h-8 mx-auto text-slate-300 opacity-60" />
                    <p className="font-semibold text-slate-600 dark:text-slate-300">No Subtitles Saved Yet</p>
                    <p className="text-xs text-slate-400">
                      Generate subtitles in Audio to SRT and they will appear here automatically.
                    </p>
                  </div>
                ) : (
                  srtList.map(renderSrtCard)
                )
              ) : (
                textList.length === 0 ? (
                  <div className="py-12 px-4 text-center text-xs text-slate-400 space-y-2">
                    <AlignLeft className="w-8 h-8 mx-auto text-slate-300 opacity-60" />
                    <p className="font-semibold text-slate-600 dark:text-slate-300">No Voiceline Texts Yet</p>
                    <p className="text-xs text-slate-400">
                      Scripts generated in Studio are auto-saved here and linked with their audio and SRT.
                    </p>
                  </div>
                ) : (
                  textList.map(renderTextCard)
                )
              )}
            </div>

            {/* Bottom Actions: Clear Queue */}
            {totalSaved > 0 && !activeLinkFilter && (
              <div className="p-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#12161e] flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                <span>
                  FIFO Max{" "}
                  {vaultTab === "audio"
                    ? `${audioList.length}/${MAX_AUDIO_LIMIT}`
                    : vaultTab === "srt"
                    ? `${srtList.length}/${MAX_SRT_LIMIT}`
                    : `${textList.length}/${MAX_TEXT_LIMIT}`}
                </span>
                <button
                  onClick={async () => {
                    const msg =
                      vaultTab === "audio"
                        ? "Clear all saved audios? This will permanently delete all stored audios from the Asset Vault and Studio/Pipeline players."
                        : vaultTab === "srt"
                        ? "Clear all saved SRT subtitles from the Asset Vault and active previews?"
                        : "Clear all saved voiceline .txt files from the Asset Vault?";
                    if (confirm(msg)) {
                      if (vaultTab === "audio") await clearAudioQueue();
                      else if (vaultTab === "srt") await clearSrtQueue();
                      else await clearTextQueue();
                      await refreshVault();
                    }
                  }}
                  className="text-rose-600 dark:text-rose-400 hover:underline font-semibold cursor-pointer"
                >
                  Clear {vaultTab === "audio" ? "Audios" : vaultTab === "srt" ? "SRTs" : "Texts"}
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Collapsed strip icons */
          <div className="flex-1 py-4 flex flex-col items-center gap-4 text-slate-400">
            <button
              onClick={() => { setIsOpen(true); setVaultTab("audio"); setActiveLinkFilter(null); }}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer relative"
              title={`Audios (${audioList.length}/${MAX_AUDIO_LIMIT})`}
            >
              <FileAudio className="w-4 h-4 text-amber-600" />
              {audioList.length > 0 && (
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-500 text-white rounded-full text-[8px] font-bold flex items-center justify-center">
                  {audioList.length}
                </span>
              )}
            </button>
            <button
              onClick={() => { setIsOpen(true); setVaultTab("srt"); setActiveLinkFilter(null); }}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer relative"
              title={`SRTs (${srtList.length}/${MAX_SRT_LIMIT})`}
            >
              <FileText className="w-4 h-4 text-blue-600" />
              {srtList.length > 0 && (
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-blue-600 text-white rounded-full text-[8px] font-bold flex items-center justify-center">
                  {srtList.length}
                </span>
              )}
            </button>
            <button
              onClick={() => { setIsOpen(true); setVaultTab("text"); setActiveLinkFilter(null); }}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer relative"
              title={`Texts (${textList.length}/${MAX_TEXT_LIMIT})`}
            >
              <AlignLeft className="w-4 h-4 text-emerald-600" />
              {textList.length > 0 && (
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-emerald-600 text-white rounded-full text-[8px] font-bold flex items-center justify-center">
                  {textList.length}
                </span>
              )}
            </button>
          </div>
        )}
      </aside>

      {/* Mobile: backdrop + floating vault button */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 md:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="md:hidden fixed bottom-4 right-4 z-40 flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold shadow-lg cursor-pointer"
          title="Open Asset Vault"
        >
          <FolderArchive className="w-4 h-4" />
          <span>Vault</span>
          {totalSaved > 0 && (
            <span className="min-w-5 h-5 px-1 rounded-full bg-white/20 text-white text-[10px] font-bold flex items-center justify-center">
              {totalSaved}
            </span>
          )}
        </button>
      )}
    </>
  );
}
