"use client";

import React, { useMemo, useState } from "react";
import { Search, Volume2, Wand2 } from "lucide-react";
import { GEMINI_VOICES } from "@/lib/personas";
import { getShortTone } from "./constants";

interface VoicePickerTabProps {
  selectedVoice: string;
  onSelectVoice: (voiceId: string) => void;
  onOpenCreateVoice: () => void;
}

export function VoicePickerTab({
  selectedVoice,
  onSelectVoice,
  onOpenCreateVoice,
}: VoicePickerTabProps) {
  const [voiceSearch, setVoiceSearch] = useState("");
  const [voiceGender, setVoiceGender] = useState<"All" | "Female" | "Male">("All");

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

  return (
    <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-xl space-y-5 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
          <Volume2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          Choose Voice
        </h3>
        <button
          type="button"
          onClick={onOpenCreateVoice}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-purple-700 dark:text-purple-200 text-sm font-semibold cursor-pointer"
        >
          <Wand2 className="w-4 h-4" />
          Create Voice
        </button>
      </div>

      {!GEMINI_VOICES.some((v) => v.id === selectedVoice) && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-2 text-sm">
          <span className="text-emerald-700 dark:text-emerald-300 font-semibold truncate">
            Custom Voice: <span className="font-mono">{selectedVoice}</span>
          </span>
          <button
            type="button"
            onClick={() => onSelectVoice("Kore")}
            className="text-emerald-700 dark:text-emerald-300 hover:underline font-semibold cursor-pointer shrink-0"
          >
            Reset to Kore
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={voiceSearch}
            onChange={(e) => setVoiceSearch(e.target.value)}
            placeholder="Search voice name or mood..."
            className="w-full bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:border-blue-500"
          />
        </div>
        <div className="flex items-center bg-slate-100 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 rounded-xl p-1 gap-1">
          {(["All", "Female", "Male"] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setVoiceGender(g)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
                voiceGender === g
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {filteredVoices.map((v) => {
          const selected = selectedVoice === v.id;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onSelectVoice(v.id)}
              title={`${v.tone}\nBest for: ${v.bestFor}`}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                selected
                  ? "bg-blue-500/15 dark:bg-blue-600/20 border-blue-500 ring-1 ring-blue-500/40"
                  : "bg-slate-50 dark:bg-[#12161e] border-slate-200 dark:border-slate-800/90 hover:border-slate-400 dark:hover:border-slate-600"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-base text-slate-900 dark:text-white truncate">
                  {v.name}
                </span>
                <span
                  className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                    v.gender === "Female"
                      ? "bg-purple-500/15 text-purple-700 dark:text-purple-300"
                      : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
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
  );
}
