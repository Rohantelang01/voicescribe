"use client";

import React, { useMemo, useState } from "react";
import { Check, Shuffle, Sparkles } from "lucide-react";
import { AVATAR_STYLES, makeRandomSeeds } from "./constants";

interface AvatarPlaygroundProps {
  avatarUrl?: string;
  avatarEmoji?: string;
  avatarStyle: string;
  onChangeStyle: (style: string) => void;
  onSelectAvatarUrl: (url: string) => void;
  onSelectEmoji: (emoji: string) => void;
}

export function AvatarPlayground({
  avatarUrl,
  avatarEmoji,
  avatarStyle,
  onChangeStyle,
  onSelectAvatarUrl,
  onSelectEmoji,
}: AvatarPlaygroundProps) {
  const [seeds, setSeeds] = useState<string[]>(() => makeRandomSeeds());
  const [showEmojiInput, setShowEmojiInput] = useState(false);

  const generatedAvatars = useMemo(
    () => seeds.map((seed) => `https://api.dicebear.com/7.x/${avatarStyle}/svg?seed=${seed}`),
    [avatarStyle, seeds]
  );

  return (
    <div className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm dark:shadow-xl space-y-5 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-amber-500 dark:text-amber-400" />
          Avatar Playground
        </h3>
        <div className="flex items-center gap-2.5">
          <select
            value={avatarStyle}
            onChange={(e) => onChangeStyle(e.target.value)}
            className="bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-700/80 rounded-xl px-3 py-2 text-sm font-medium text-slate-800 dark:text-slate-200 outline-none cursor-pointer"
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
            className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-[#222937] dark:hover:bg-[#2a3344] border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 text-sm font-semibold py-2 px-3.5 rounded-xl active:scale-95 transition-all cursor-pointer"
          >
            <Shuffle className="w-4 h-4" />
            Shuffle
          </button>
          <button
            type="button"
            onClick={() => setShowEmojiInput(!showEmojiInput)}
            className="bg-slate-50 hover:bg-slate-100 dark:bg-[#12161e] dark:hover:bg-[#222937] border border-slate-200 dark:border-slate-700/80 text-base py-1.5 px-3 rounded-xl cursor-pointer"
            title="Use emoji instead"
          >
            {avatarEmoji || "🎙️"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-5 sm:grid-cols-10 gap-3 p-4 bg-slate-50 dark:bg-[#12161e] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl">
        {generatedAvatars.map((avUrl, idx) => {
          const isCurrent = avatarUrl === avUrl;
          return (
            <button
              key={avUrl}
              type="button"
              onClick={() => onSelectAvatarUrl(avUrl)}
              className={`relative aspect-square rounded-full overflow-hidden border-2 bg-slate-200/60 dark:bg-slate-800/60 transition-all hover:scale-110 active:scale-95 cursor-pointer ${
                isCurrent
                  ? "border-indigo-500 ring-2 ring-indigo-500/30 scale-105"
                  : "border-slate-200 dark:border-slate-700/80 hover:border-indigo-400"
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
            value={avatarEmoji || "🎙️"}
            onChange={(e) => onSelectEmoji(e.target.value)}
            className="w-16 text-center text-2xl bg-slate-50 dark:bg-[#12161e] border border-slate-300 dark:border-slate-700 rounded-xl py-2 text-slate-900 dark:text-white outline-none focus:border-blue-500"
          />
          <span className="text-sm text-slate-500 dark:text-slate-400">Custom emoji fallback</span>
        </div>
      )}
    </div>
  );
}
