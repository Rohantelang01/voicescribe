"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Bot,
  Send,
  Trash2,
  Zap,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Square,
  Key,
  Cpu,
  Play,
  Sliders,
} from "lucide-react";
import { TTSPoolState } from "@/lib/tts-projects";
import {
  GEMINI_TEXT_MODELS,
  GROQ_TEXT_MODELS,
  GROQ_EXTRA_TEST_MODELS,
} from "@/lib/gemini-text-models";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string;
  latencyMs?: number;
  tokens?: number;
}

type PingStatus =
  | { state: "idle" }
  | { state: "testing" }
  | { state: "ok"; latencyMs: number; resolvedModel: string }
  | { state: "error"; message: string; status?: number };

interface ModelTestChatTabProps {
  poolState: TTSPoolState;
  onOpenKeys: () => void;
}

export default function ModelTestChatTab({
  poolState,
  onOpenKeys,
}: ModelTestChatTabProps) {
  const [provider, setProvider] = useState<"gemini" | "groq">("gemini");
  const [selectedModel, setSelectedModel] = useState<string>(GEMINI_TEXT_MODELS[0].id);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    poolState.activeProjectId
  );
  const [systemPrompt, setSystemPrompt] = useState<string>("");
  const [showSystemPrompt, setShowSystemPrompt] = useState<boolean>(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState<string>("");
  const [isSending, setIsSending] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [pingMap, setPingMap] = useState<Record<string, PingStatus>>({});
  const [isPingingAll, setIsPingingAll] = useState<boolean>(false);
  const cancelPingRef = useRef<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  const activeProject =
    poolState.projects.find((p) => p.id === selectedProjectId) ||
    poolState.projects[0];

  const activeApiKey =
    provider === "groq"
      ? (poolState.groqApiKey || "").trim()
      : (activeProject?.apiKey || "").trim();

  const modelsList =
    provider === "groq"
      ? [...GROQ_TEXT_MODELS, ...GROQ_EXTRA_TEST_MODELS]
      : GEMINI_TEXT_MODELS;

  const activeModelMeta = modelsList.find((m) => m.id === selectedModel) || modelsList[0];

  const handleProviderChange = (next: "gemini" | "groq") => {
    setProvider(next);
    setSelectedModel(next === "groq" ? GROQ_TEXT_MODELS[0].id : GEMINI_TEXT_MODELS[0].id);
    setChatError(null);
  };

  const handleSendMessage = async () => {
    const trimmed = inputText.trim();
    if (!trimmed || isSending) return;

    if (!activeApiKey) {
      setChatError(
        `Missing ${provider === "groq" ? "Groq" : "Gemini"} API key. Click Keys to add one.`
      );
      onOpenKeys();
      return;
    }

    const userMsg: ChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: "user",
      content: trimmed,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputText("");
    setChatError(null);
    setIsSending(true);

    try {
      const res = await fetch("/api/test-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          model: selectedModel,
          apiKey: activeApiKey,
          systemPrompt: systemPrompt.trim() || undefined,
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const usage = data.usage as Record<string, unknown> | null;
      const totalTokens =
        typeof usage?.totalTokenCount === "number"
          ? usage.totalTokenCount
          : typeof usage?.total_tokens === "number"
          ? usage.total_tokens
          : undefined;

      const assistantMsg: ChatMessage = {
        id: `msg_${Date.now()}_a`,
        role: "assistant",
        content: data.reply || "(Empty response)",
        model: data.model || selectedModel,
        latencyMs: data.latencyMs,
        tokens: totalTokens,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      setPingMap((prev) => ({
        ...prev,
        [selectedModel]: {
          state: "ok",
          latencyMs: data.latencyMs || 0,
          resolvedModel: data.model || selectedModel,
        },
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to get model response";
      setChatError(msg);
      setPingMap((prev) => ({
        ...prev,
        [selectedModel]: { state: "error", message: msg },
      }));
    } finally {
      setIsSending(false);
    }
  };

  const pingSingleModel = async (modelId: string) => {
    if (!activeApiKey) {
      setChatError(
        `Missing ${provider === "groq" ? "Groq" : "Gemini"} API key. Click Keys to add one.`
      );
      onOpenKeys();
      return;
    }

    setPingMap((prev) => ({ ...prev, [modelId]: { state: "testing" } }));
    try {
      const res = await fetch("/api/test-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          model: modelId,
          apiKey: activeApiKey,
          temperature: 0,
          messages: [{ role: "user", content: "Reply with OK only." }],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPingMap((prev) => ({
          ...prev,
          [modelId]: {
            state: "error",
            status: data.status || res.status,
            message: data.error || `Failed (${res.status})`,
          },
        }));
      } else {
        setPingMap((prev) => ({
          ...prev,
          [modelId]: {
            state: "ok",
            latencyMs: data.latencyMs || 0,
            resolvedModel: data.model || modelId,
          },
        }));
      }
    } catch (err: unknown) {
      setPingMap((prev) => ({
        ...prev,
        [modelId]: {
          state: "error",
          message: err instanceof Error ? err.message : "Network error",
        },
      }));
    }
  };

  const handlePingAll = async () => {
    if (!activeApiKey) {
      setChatError(
        `Missing ${provider === "groq" ? "Groq" : "Gemini"} API key. Click Keys to add one.`
      );
      onOpenKeys();
      return;
    }

    cancelPingRef.current = false;
    setIsPingingAll(true);
    setChatError(null);

    for (const m of modelsList) {
      if (cancelPingRef.current) break;
      await pingSingleModel(m.id);
      if (cancelPingRef.current) break;
      // Short spacing so 5-RPM models don't trip bursts unnecessarily
      await new Promise((r) => setTimeout(r, 350));
    }

    setIsPingingAll(false);
  };

  return (
    <div className="space-y-6 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:space-y-4">
      {/* Header */}
      <div className="shrink-0 p-5 rounded-2xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              AI Model Test Chatbot &amp; Live Quota Checker
            </h2>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30 font-semibold">
              Capability-Ordered
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Test karo kaunse Gemini, Gemma 4, aur Groq text models aapki API key par live chal rahe hain — single-click ping ya multi-turn chat se verify karein.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#1e2633] p-1 rounded-lg border border-slate-200 dark:border-slate-800 font-semibold">
            <button
              type="button"
              onClick={() => handleProviderChange("gemini")}
              className={`px-3 py-1 rounded-md cursor-pointer transition-all ${
                provider === "gemini"
                  ? "bg-white dark:bg-[#181e28] text-slate-900 dark:text-white shadow-2xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Gemini / Gemma (10)
            </button>
            <button
              type="button"
              onClick={() => handleProviderChange("groq")}
              className={`px-3 py-1 rounded-md cursor-pointer transition-all ${
                provider === "groq"
                  ? "bg-white dark:bg-[#181e28] text-slate-900 dark:text-white shadow-2xs"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Groq ({GROQ_TEXT_MODELS.length + GROQ_EXTRA_TEST_MODELS.length})
            </button>
          </div>

          {provider === "gemini" && (
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#12161e] border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100"
            >
              {poolState.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.apiKey.trim() ? "✓" : "(No Key)"}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onOpenKeys}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#181e28] hover:bg-slate-50 dark:hover:bg-[#1e2633] border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
          >
            <Key className="w-3.5 h-3.5 text-amber-600" />
            <span>Keys</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:flex-1 lg:min-h-0">
        {/* Left: Capability-ordered Model Matrix & Ping Tester */}
        <div className="lg:col-span-5 space-y-3 min-w-0 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1.5">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Cpu className="w-4 h-4 text-amber-600" />
                <span>Models (Capability Order)</span>
              </div>

              {isPingingAll ? (
                <button
                  type="button"
                  onClick={() => {
                    cancelPingRef.current = true;
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePingAll}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer shadow-2xs"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>Ping All Models</span>
                </button>
              )}
            </div>

            <div className="space-y-1.5 max-h-[540px] lg:max-h-none overflow-y-auto lg:overflow-visible overscroll-contain pr-1">
              {modelsList.map((m, idx) => {
                const isSelected = selectedModel === m.id;
                const status = pingMap[m.id] || { state: "idle" };
                return (
                  <div
                    key={m.id}
                    onClick={() => {
                      setSelectedModel(m.id);
                      setChatError(null);
                    }}
                    className={`p-2.5 rounded-xl border text-xs transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? "bg-amber-50/80 border-amber-400 ring-1 ring-amber-300"
                        : "bg-slate-50/70 dark:bg-[#141922] hover:bg-slate-100/80 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono font-bold text-slate-400">
                          #{idx + 1}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {m.name}
                        </span>
                        <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 font-semibold text-slate-600 dark:text-slate-300">
                          {m.badge}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                        <span>{m.id}</span>
                        <span>&bull;</span>
                        <span>{m.rpm} RPM</span>
                        <span>&bull;</span>
                        <span>{m.rpd} RPD</span>
                      </div>
                      {status.state === "error" && (
                        <p className="text-[10px] text-rose-600 dark:text-rose-400 mt-1 line-clamp-2">
                          {status.message}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {status.state === "testing" && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                      )}
                      {status.state === "ok" && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-mono font-bold flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          {status.latencyMs}ms
                        </span>
                      )}
                      {status.state === "error" && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300 font-mono font-bold flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" />
                          {status.status || "ERR"}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          pingSingleModel(m.id);
                        }}
                        disabled={status.state === "testing" || isPingingAll}
                        className="p-1.5 rounded-lg bg-white dark:bg-[#181e28] hover:bg-amber-100 dark:hover:bg-amber-500/25 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-800 disabled:opacity-40 cursor-pointer"
                        title={`Ping ${m.id}`}
                      >
                        <Play className="w-3 h-3 fill-current" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Multi-Turn Chatbot Window */}
        <div className="lg:col-span-7 min-w-0 lg:min-h-0 lg:flex lg:flex-col">
          <div className="flex flex-col h-[620px] lg:h-full lg:min-h-0 rounded-2xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 shadow-2xs overflow-hidden">
            {/* Chat Top Bar */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#12161e]/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white truncate">
                    {activeModelMeta.name}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">
                    {activeModelMeta.id} • {activeModelMeta.rpm} RPM • {activeModelMeta.rpd} RPD
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowSystemPrompt(!showSystemPrompt)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                    showSystemPrompt
                      ? "bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200"
                      : "bg-white dark:bg-[#181e28] hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <Sliders className="w-3 h-3" />
                  <span>System Prompt</span>
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setChatError(null);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#181e28] hover:bg-rose-50 dark:hover:bg-rose-500/15 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600 text-[11px] font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            {showSystemPrompt && (
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-amber-50/40 dark:bg-amber-500/10">
                <input
                  type="text"
                  value={systemPrompt}
                  onChange={(e) => setSystemPrompt(e.target.value)}
                  placeholder="Optional system instruction (e.g. Reply in crisp Hinglish in 2 lines)..."
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#181e28] border border-slate-300 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-amber-500"
                />
              </div>
            )}

            {/* Chat Messages */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-3 bg-slate-50/40 dark:bg-[#12161e]/40">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 px-6 space-y-2">
                  <Bot className="w-10 h-10 text-slate-300" />
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Chat with {activeModelMeta.name}
                  </p>
                  <p className="text-[11px] text-slate-400 max-w-sm">
                    Left list se koi bhi model select karke test prompt bhejein, ya{" "}
                    <b>Ping All Models</b> dabakar saare free-tier models ek saath verify karein.
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                        m.role === "user"
                          ? "bg-amber-500 text-slate-950 font-medium"
                          : "bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                      }`}
                    >
                      <div className="whitespace-pre-wrap break-words">{m.content}</div>
                      {m.role === "assistant" && (
                        <div className="mt-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/70 flex items-center gap-2 text-[9.5px] font-mono text-slate-400">
                          <span>{m.model}</span>
                          {typeof m.latencyMs === "number" && (
                            <>
                              <span>&bull;</span>
                              <span>{m.latencyMs}ms</span>
                            </>
                          )}
                          {typeof m.tokens === "number" && (
                            <>
                              <span>&bull;</span>
                              <span>{m.tokens} tokens</span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}

              {isSending && (
                <div className="flex justify-start">
                  <div className="px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#181e28] border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />
                    <span>Waiting for {activeModelMeta.id}...</span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {chatError && (
              <div className="px-4 py-2 bg-rose-50 dark:bg-rose-500/10 border-t border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-300 text-[11px] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span className="break-words">{chatError}</span>
              </div>
            )}

            {/* Chat Input */}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#181e28] flex items-end gap-2">
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                rows={2}
                placeholder={`Message ${activeModelMeta.name} (Enter to send)...`}
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#12161e] border border-slate-300 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 resize-none focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleSendMessage}
                disabled={isSending || !inputText.trim()}
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 shadow-2xs"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
