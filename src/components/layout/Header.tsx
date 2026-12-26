"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Mic,
  FileText,
  Sparkles,
  Merge,
  Key,
  Scissors,
  Bot,
  User,
} from "lucide-react";
import {
  FEATURE_ORDER,
  useFeatureTitles,
  type FeatureTabId,
} from "@/lib/feature-titles";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export type ActiveTab =
  | "studio"
  | "transcribe"
  | "cleaner"
  | "merger"
  | "srt-cleaner"
  | "chat-test";

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onOpenKeys: () => void;
  /** Keys missing shows an amber indicator dot on the key button */
  showKeyWarning?: boolean;
}

export default function Header({
  activeTab,
  onTabChange,
  onOpenKeys,
  showKeyWarning,
}: HeaderProps) {
  const titles = useFeatureTitles();

  const icons: Record<FeatureTabId, React.ReactNode> = {
    studio: <Mic className="w-4 h-4" />,
    merger: <Merge className="w-4 h-4" />,
    cleaner: <Sparkles className="w-4 h-4" />,
    transcribe: <FileText className="w-4 h-4" />,
    "srt-cleaner": <Scissors className="w-4 h-4" />,
    "chat-test": <Bot className="w-4 h-4" />,
  };

  return (
    <header className="sticky top-0 z-40 shrink-0 bg-white/85 dark:bg-[#141922]/90 backdrop-blur-lg border-b border-slate-200/80 dark:border-slate-800/80 transition-colors">
      <div className="w-full px-4 sm:px-5 lg:px-6">
        <div className="h-[64px] flex items-center justify-between gap-4">
          {/* Left: Brand Logo */}
          <button
            type="button"
            onClick={() => onTabChange("studio")}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer"
          >
            <Image
              src="/logo.svg"
              alt="VoiceScribe logo"
              width={32}
              height={32}
              className="rounded-xl shadow-sm shrink-0"
            />
            <span className="font-extrabold text-[18px] tracking-tight text-slate-900 dark:text-white">
              VoiceScribe
            </span>
          </button>

          {/* Center: Clean LearningWay Minimal Underline Navigation */}
          <nav className="hidden lg:flex items-center gap-1 min-w-0 overflow-x-auto scrollbar-none">
            {FEATURE_ORDER.map((id) => {
              const isActive = activeTab === id;
              const label = titles[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onTabChange(id as ActiveTab)}
                  className={`relative whitespace-nowrap px-3 py-2 text-[13.5px] rounded-xl transition-all cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? "font-bold text-slate-900 dark:text-white bg-slate-100/90 dark:bg-white/8"
                      : "font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-white/5"
                  }`}
                >
                  <span>{label}</span>
                  {isActive && (
                    <span className="absolute left-3 right-3 bottom-1 h-[2px] rounded-full bg-blue-600 dark:bg-blue-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Compact Action Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />

            <button
              type="button"
              onClick={onOpenKeys}
              className="relative w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 border border-slate-200 dark:border-slate-700/80 text-amber-600 dark:text-amber-400 transition-colors cursor-pointer"
              title="API Keys & Default Models"
              aria-label="API Keys & Default Models"
            >
              <Key className="w-4 h-4" />
              {showKeyWarning && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-white dark:border-[#141922]" />
              )}
            </button>

            <Link
              href="/profile"
              className="flex items-center gap-2 h-9 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-sm transition-all shrink-0"
              title="Open Character Profile"
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:inline">Profile</span>
            </Link>
          </div>
        </div>

        {/* Mobile / Tablet Nav Strip */}
        <nav className="lg:hidden flex items-center gap-1 overflow-x-auto scrollbar-none pb-2.5 -mx-1 px-1">
          {FEATURE_ORDER.map((id) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id as ActiveTab)}
                className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  isActive
                    ? "font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-white/10"
                    : "font-medium text-slate-600 dark:text-slate-300"
                }`}
              >
                {icons[id]}
                <span>{titles[id]}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
