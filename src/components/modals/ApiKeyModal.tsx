"use client";

import React, { useState } from "react";
import {
  X,
  Key,
  AlertCircle,
  Eye,
  EyeOff,
  Check,
  Cpu,
  Plus,
  Trash2,
  Edit2,
  CheckCheck,
  ExternalLink,
  RotateCcw,
  Copy,
  Sparkles,
  MessageSquare,
  Volume2,
  Mic,
} from "lucide-react";
import {
  TTSPoolState,
  TTSModelId,
  TTS_MODELS,
  STT_MODELS,
  DEFAULT_TEXT_MODEL,
  DEFAULT_TEXT_PROVIDER,
  DEFAULT_STT_MODEL,
  saveTTSPoolState,
  validateApiKeyUniqueness,
  getRemainingRequests,
  createNewProject,
  createInitialModelUsage,
  getCurrentQuotaCycleId,
} from "@/lib/tts-projects";
import { GEMINI_TEXT_MODELS, GROQ_TEXT_MODELS } from "@/lib/gemini-text-models";

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  poolState: TTSPoolState;
  onSaveState: (newState: TTSPoolState) => void;
}

export default function ApiKeyModal(props: ApiKeyModalProps) {
  if (!props.isOpen) return null;
  return (
    <ApiKeyModalContent
      key={`${props.poolState.activeProjectId}-${props.poolState.projects.length}`}
      {...props}
    />
  );
}

function ApiKeyModalContent({
  onClose,
  poolState,
  onSaveState,
}: ApiKeyModalProps) {
  const [localState, setLocalState] = useState<TTSPoolState>(poolState);
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [showGroqKey, setShowGroqKey] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [modelTab, setModelTab] = useState<"text" | "tts" | "stt">("text");

  const activeTextProvider = localState.defaultTextProvider || DEFAULT_TEXT_PROVIDER;
  const activeTextModel = localState.defaultTextModel || DEFAULT_TEXT_MODEL;
  const activeSttModel = localState.defaultSttModel || DEFAULT_STT_MODEL;

  const textModelOptions =
    activeTextProvider === "gemini" ? GEMINI_TEXT_MODELS : GROQ_TEXT_MODELS;
  const activeTextLabel =
    [...GROQ_TEXT_MODELS, ...GEMINI_TEXT_MODELS].find((m) => m.id === activeTextModel)?.name ||
    activeTextModel;
  const activeSttLabel =
    STT_MODELS.find((m) => m.id === activeSttModel)?.name || activeSttModel;

  const selectedModelInfo =
    TTS_MODELS.find((m) => m.id === localState.selectedModel) || TTS_MODELS[0];
  const isGroqModel = selectedModelInfo.id.includes("orpheus");
  const modelDailyLimit = selectedModelInfo.dailyLimit || 10;

  const configuredGeminiCount = localState.projects.filter((p) => !!p.apiKey.trim()).length;
  const hasGroqKey = !!localState.groqApiKey?.trim();
  const totalGeminiQuotaLeft = isGroqModel
    ? modelDailyLimit
    : localState.projects.reduce((sum, p) => {
        if (!p.apiKey.trim()) return sum;
        return sum + getRemainingRequests(p, localState.selectedModel, modelDailyLimit);
      }, 0);
  const totalGeminiQuotaMax = isGroqModel
    ? modelDailyLimit
    : configuredGeminiCount * modelDailyLimit;

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 1800);
  };

  const persistState = (stateToSave: TTSPoolState, notice = "Saved locally") => {
    saveTTSPoolState(stateToSave);
    onSaveState(stateToSave);
    flashNotice(notice);
  };

  const handleKeyChange = (projectId: string, newKey: string) => {
    const error = validateApiKeyUniqueness(projectId, newKey, localState.projects);
    setErrors((prev) => ({ ...prev, [projectId]: error || "" }));

    const updated: TTSPoolState = {
      ...localState,
      projects: localState.projects.map((p) =>
        p.id === projectId ? { ...p, apiKey: newKey } : p
      ),
    };
    setLocalState(updated);
    if (!error) {
      saveTTSPoolState(updated);
      onSaveState(updated);
    }
  };

  const handleGroqKeyChange = (newKey: string) => {
    const updated: TTSPoolState = { ...localState, groqApiKey: newKey };
    setLocalState(updated);
    saveTTSPoolState(updated);
    onSaveState(updated);
  };

  const handleAddProject = () => {
    const count = localState.projects.length + 1;
    const newProj = createNewProject(`Google Cloud Project ${count}`);
    const updated: TTSPoolState = {
      ...localState,
      projects: [...localState.projects, newProj],
    };
    setLocalState(updated);
    persistState(updated, `Added ${newProj.name}`);
  };

  const handleDeleteProject = (projectId: string) => {
    if (localState.projects.length <= 1) {
      alert("At least one Gemini project entry is required.");
      return;
    }
    const updatedProjects = localState.projects.filter((p) => p.id !== projectId);
    const updatedActiveId =
      localState.activeProjectId === projectId
        ? updatedProjects[0].id
        : localState.activeProjectId;

    const updated: TTSPoolState = {
      ...localState,
      activeProjectId: updatedActiveId,
      projects: updatedProjects,
    };
    setLocalState(updated);
    persistState(updated, "Removed project");
  };

  const handleRenameProject = (projectId: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const updated: TTSPoolState = {
      ...localState,
      projects: localState.projects.map((p) =>
        p.id === projectId ? { ...p, name: trimmed } : p
      ),
    };
    setLocalState(updated);
    persistState(updated, "Renamed project");
  };

  const handleResetProjectQuota = (projectId: string) => {
    const updated: TTSPoolState = {
      ...localState,
      projects: localState.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              dailyUsage: {
                cycleDate: getCurrentQuotaCycleId(),
                models: createInitialModelUsage(),
              },
            }
          : p
      ),
    };
    setLocalState(updated);
    persistState(updated, "Quota counter reset");
  };

  const handleCopyKey = async (id: string, value: string) => {
    if (!value.trim()) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      /* ignore clipboard error */
    }
  };

  const handleDone = () => {
    const hasAnyError = Object.values(errors).some((e) => Boolean(e && e.trim()));
    if (hasAnyError) return;
    persistState(localState);
    onClose();
  };

  const inputClass =
    "w-full bg-slate-50 dark:bg-[#12161e] border border-slate-300/80 dark:border-slate-700/80 rounded-xl pl-4 pr-20 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[960px] max-h-[92vh] bg-[#faf7f2] dark:bg-[#0f131a] border border-slate-200 dark:border-slate-800/90 rounded-3xl shadow-2xl overflow-hidden flex flex-col text-slate-900 dark:text-slate-100">
        {/* Minimal LearningWay Top Header */}
        <div className="shrink-0 h-[66px] px-6 flex items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#141922]/95 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center shadow-md shrink-0">
              <Key className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h2 className="font-bold text-lg tracking-tight text-slate-900 dark:text-white truncate">
                  API Keys &amp; Quotas
                </h2>
                {savedNotice && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-semibold">
                    <CheckCheck className="w-3.5 h-3.5" />
                    {savedNotice}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Stored only in your browser LocalStorage
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700/80 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* 3 Live Summary Stat Tiles (LearningWay style) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-blue-500/10 border border-blue-500/25 rounded-2xl p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-blue-300/80">
                Gemini Keys Ready
              </div>
              <div className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">
                {configuredGeminiCount} / {localState.projects.length}
              </div>
            </div>

            <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-300/80">
                {isGroqModel ? "Active TTS Limit" : "Daily TTS Left"}
              </div>
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {isGroqModel
                  ? `${modelDailyLimit} RPD`
                  : `${totalGeminiQuotaLeft} / ${totalGeminiQuotaMax}`}
              </div>
            </div>

            <div
              className={`rounded-2xl p-4 border ${
                hasGroqKey
                  ? "bg-purple-500/10 border-purple-500/25"
                  : "bg-amber-500/10 border-amber-500/30"
              }`}
            >
              <div
                className={`text-xs font-bold uppercase tracking-wider ${
                  hasGroqKey ? "text-purple-300/80" : "text-amber-300/80"
                }`}
              >
                Groq Key
              </div>
              <div
                className={`text-2xl font-extrabold mt-1 ${
                  hasGroqKey ? "text-purple-700 dark:text-purple-300" : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {hasGroqKey ? "Connected" : "Missing"}
              </div>
            </div>
          </div>

          {/* Section 1: Groq API Key */}
          <section className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Cpu className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Groq API Key</h3>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300">
                  Whisper &amp; Fast LLM
                </span>
              </div>
              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-300 hover:underline"
              >
                Get Free Key
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="relative">
              <input
                type={showGroqKey ? "text" : "password"}
                value={localState.groqApiKey || ""}
                onChange={(e) => handleGroqKeyChange(e.target.value)}
                placeholder="gsk_..."
                className={inputClass}
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {hasGroqKey && (
                  <button
                    type="button"
                    onClick={() => handleCopyKey("groq", localState.groqApiKey || "")}
                    className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    title="Copy key"
                  >
                    {copiedId === "groq" ? (
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowGroqKey(!showGroqKey)}
                  className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  title={showGroqKey ? "Hide key" : "Show key"}
                >
                  {showGroqKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </section>

          {/* Section 2: Google Gemini API Key Pool */}
          <section className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Gemini Key Pool</h3>
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-300 hover:underline ml-1"
                >
                  Get Free Key
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <button
                type="button"
                onClick={handleAddProject}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold shadow-md active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Project
              </button>
            </div>

            <div className="space-y-3.5">
              {localState.projects.map((proj, idx) => {
                const isKeyVisible = showKeys[proj.id] || false;
                const isActive = localState.activeProjectId === proj.id;
                const err = errors[proj.id];
                const activeLimit = isGroqModel ? 10 : modelDailyLimit;
                const remaining = getRemainingRequests(proj, localState.selectedModel, activeLimit);
                const pct = Math.min(Math.max((remaining / activeLimit) * 100, 0), 100);
                const isEditingThisName = editingNameId === proj.id;
                const barColor =
                  remaining === 0
                    ? "bg-rose-500"
                    : remaining <= 3
                    ? "bg-amber-500"
                    : "bg-emerald-500";

                return (
                  <div
                    key={proj.id}
                    className={`rounded-2xl p-4 border space-y-3 transition-colors ${
                      isActive
                        ? "bg-blue-50/70 dark:bg-[#141a25] border-blue-500/60"
                        : "bg-slate-50 dark:bg-[#12161e] border-slate-200 dark:border-slate-800/90"
                    }`}
                  >
                    {/* Project Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                            isActive
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                          }`}
                        >
                          {idx + 1}
                        </span>

                        {isEditingThisName ? (
                          <input
                            type="text"
                            defaultValue={proj.name}
                            onBlur={(e) => {
                              handleRenameProject(proj.id, e.target.value);
                              setEditingNameId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleRenameProject(
                                  proj.id,
                                  (e.target as HTMLInputElement).value
                                );
                                setEditingNameId(null);
                              }
                            }}
                            autoFocus
                            className="text-sm font-bold px-2.5 py-1 rounded-lg bg-[#faf7f2] dark:bg-[#0f131a] border border-blue-500 text-slate-900 dark:text-white outline-none"
                          />
                        ) : (
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {proj.name}
                            </span>
                            <button
                              type="button"
                              onClick={() => setEditingNameId(proj.id)}
                              className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer shrink-0"
                              title="Rename project"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        {isActive && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-700 dark:text-blue-300 shrink-0">
                            Active
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Left:{" "}
                          <strong
                            className={
                              remaining === 0
                                ? "text-rose-600 dark:text-rose-400"
                                : remaining <= 3
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-emerald-600 dark:text-emerald-400"
                            }
                          >
                            {remaining} / {activeLimit}
                          </strong>
                        </span>

                        <button
                          type="button"
                          onClick={() => handleResetProjectQuota(proj.id)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          title="Reset quota counter"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const updated = { ...localState, activeProjectId: proj.id };
                            setLocalState(updated);
                            persistState(updated, `Selected ${proj.name}`);
                          }}
                          className={`text-xs px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                            isActive
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 dark:bg-[#222937] hover:bg-slate-200 dark:hover:bg-[#2a3344] border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                          }`}
                        >
                          {isActive ? "Selected" : "Select"}
                        </button>

                        {localState.projects.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteProject(proj.id)}
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                            title="Delete project"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quota Bar */}
                    <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {/* Key Input */}
                    <div className="relative">
                      <input
                        type={isKeyVisible ? "text" : "password"}
                        value={proj.apiKey}
                        onChange={(e) => handleKeyChange(proj.id, e.target.value)}
                        placeholder="AIzaSy..."
                        className={`${inputClass} ${
                          err ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20" : ""
                        }`}
                      />
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                        {proj.apiKey.trim() && (
                          <button
                            type="button"
                            onClick={() => handleCopyKey(proj.id, proj.apiKey)}
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            title="Copy key"
                          >
                            {copiedId === proj.id ? (
                              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setShowKeys((prev) => ({ ...prev, [proj.id]: !isKeyVisible }))
                          }
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          title={isKeyVisible ? "Hide key" : "Show key"}
                        >
                          {isKeyVisible ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {err && (
                      <p className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400 font-medium">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{err}</span>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 3: Default Models (Text → Text, Text → Audio, Audio → Text) */}
          <section className="bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Default Models</h3>

              <div className="flex items-center bg-slate-50 dark:bg-[#12161e] border border-slate-200 dark:border-slate-800 rounded-xl p-1 gap-1">
                {(
                  [
                    { id: "text", label: "Text → Text", icon: <MessageSquare className="w-3.5 h-3.5" /> },
                    { id: "tts", label: "Text → Audio", icon: <Volume2 className="w-3.5 h-3.5" /> },
                    { id: "stt", label: "Audio → Text", icon: <Mic className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((tab) => {
                  const active = modelTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setModelTab(tab.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                        active
                          ? "bg-blue-600 text-white"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                      }`}
                    >
                      {tab.icon}
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Compact 3-chip active summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setModelTab("text")}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  modelTab === "text"
                    ? "bg-blue-500/15 border-blue-500/50"
                    : "bg-slate-50 dark:bg-[#12161e] border-slate-200/80 dark:border-slate-800/80 hover:border-slate-700"
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Text → Text
                </div>
                <div className="font-bold text-slate-900 dark:text-white truncate mt-0.5">{activeTextLabel}</div>
              </button>
              <button
                type="button"
                onClick={() => setModelTab("tts")}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  modelTab === "tts"
                    ? "bg-blue-500/15 border-blue-500/50"
                    : "bg-slate-50 dark:bg-[#12161e] border-slate-200/80 dark:border-slate-800/80 hover:border-slate-700"
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Text → Audio
                </div>
                <div className="font-bold text-slate-900 dark:text-white truncate mt-0.5">
                  {selectedModelInfo.name}
                </div>
              </button>
              <button
                type="button"
                onClick={() => setModelTab("stt")}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  modelTab === "stt"
                    ? "bg-blue-500/15 border-blue-500/50"
                    : "bg-slate-50 dark:bg-[#12161e] border-slate-200/80 dark:border-slate-800/80 hover:border-slate-700"
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Audio → Text
                </div>
                <div className="font-bold text-slate-900 dark:text-white truncate mt-0.5">{activeSttLabel}</div>
              </button>
            </div>

            {/* Text → Text Picker */}
            {modelTab === "text" && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  {(["groq", "gemini"] as const).map((prov) => {
                    const active = activeTextProvider === prov;
                    return (
                      <button
                        key={prov}
                        type="button"
                        onClick={() => {
                          const nextDefault =
                            prov === "gemini" ? GEMINI_TEXT_MODELS[0].id : GROQ_TEXT_MODELS[0].id;
                          const updated: TTSPoolState = {
                            ...localState,
                            defaultTextProvider: prov,
                            defaultTextModel: nextDefault,
                          };
                          setLocalState(updated);
                          persistState(updated, `Text provider: ${prov.toUpperCase()}`);
                        }}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          active
                            ? "bg-purple-600 border-purple-500 text-white"
                            : "bg-slate-50 dark:bg-[#12161e] border-slate-300/80 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:border-slate-500"
                        }`}
                      >
                        {prov === "groq" ? "Groq" : "Gemini"}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[280px] overflow-y-auto pr-1">
                  {textModelOptions.map((m) => {
                    const isSelected = activeTextModel === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          const updated: TTSPoolState = {
                            ...localState,
                            defaultTextProvider: activeTextProvider,
                            defaultTextModel: m.id,
                          };
                          setLocalState(updated);
                          persistState(updated, `Text model: ${m.name}`);
                        }}
                        className={`p-3.5 rounded-2xl text-left border transition-all cursor-pointer ${
                          isSelected
                            ? "bg-blue-600/20 border-blue-500 ring-1 ring-blue-500/40"
                            : "bg-slate-50 dark:bg-[#12161e] hover:border-slate-600 border-slate-200 dark:border-slate-800/90"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-slate-900 dark:text-white truncate">{m.name}</span>
                          {isSelected && (
                            <span className="w-5 h-5 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
                              <Check className="w-3 h-3 text-white" />
                            </span>
                          )}
                        </div>
                        <div className="mt-1 inline-block text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300">
                          {m.badge}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                          {m.rpm} RPM &bull; {m.rpd} RPD
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Text → Audio Picker */}
            {modelTab === "tts" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {TTS_MODELS.map((m) => {
                  const isSelected = localState.selectedModel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        const updated: TTSPoolState = {
                          ...localState,
                          selectedModel: m.id as TTSModelId,
                        };
                        setLocalState(updated);
                        persistState(updated, `TTS model: ${m.name}`);
                      }}
                      className={`p-4 rounded-2xl text-left border transition-all cursor-pointer ${
                        isSelected
                          ? "bg-blue-600/20 border-blue-500 ring-1 ring-blue-500/40"
                          : "bg-slate-50 dark:bg-[#12161e] hover:border-slate-600 border-slate-200 dark:border-slate-800/90"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white truncate">{m.name}</span>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 text-white" />
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 inline-block text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300">
                        {m.badge}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">{m.speedNote}</div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Audio → Text Picker */}
            {modelTab === "stt" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STT_MODELS.map((m) => {
                  const isSelected = activeSttModel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        const updated: TTSPoolState = {
                          ...localState,
                          defaultSttModel: m.id,
                        };
                        setLocalState(updated);
                        persistState(updated, `STT model: ${m.name}`);
                      }}
                      className={`p-4 rounded-2xl text-left border transition-all cursor-pointer ${
                        isSelected
                          ? "bg-blue-600/20 border-blue-500 ring-1 ring-blue-500/40"
                          : "bg-slate-50 dark:bg-[#12161e] hover:border-slate-600 border-slate-200 dark:border-slate-800/90"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white truncate">{m.name}</span>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 text-white" />
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 uppercase">
                          {m.provider}
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-700 dark:text-purple-300">
                          {m.badge}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">{m.speedNote}</div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-[#141922]">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {configuredGeminiCount} Gemini + {hasGroqKey ? "1" : "0"} Groq key configured
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDone}
              className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-md active:scale-95 transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
