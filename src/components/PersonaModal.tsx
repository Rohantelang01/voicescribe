"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  User,
  Sparkles,
  Save,
  Trash2,
  Download,
  Upload,
  RotateCcw,
  Plus,
  Volume2,
  Copy,
  Check,
  Bot,
  Clipboard,
  Wand2,
  ListMusic,
  Loader2,
  AlertCircle,
} from "lucide-react";
import {
  PersonaConfig,
  GEMINI_VOICES,
  DEFAULT_PERSONAS,
  DesignedVoiceRecord,
  loadDesignedVoices,
  saveDesignedVoice,
  deleteDesignedVoice,
  saveSinglePersona,
  deletePersona,
  exportPersonasToJson,
  importPersonasFromJson,
  resetPersonasToDefaults,
} from "@/lib/personas";
import {
  PERSONA_BUILDER_PROMPT,
  PERSONA_BUILDER_PROMPT_FILENAME,
} from "@/lib/persona-builder-prompt";
import { GEMINI_TEXT_MODELS, GROQ_TEXT_MODELS } from "@/lib/gemini-text-models";
import type { TTSPoolState } from "@/lib/tts-projects";

interface PersonaModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPersona: PersonaConfig;
  allPersonas: Record<string, PersonaConfig>;
  onPersonasChange: (updatedPersonas: Record<string, PersonaConfig>, activeId: string) => void;
  poolState: TTSPoolState;
  onOpenKeys: () => void;
}

export default function PersonaModal({
  isOpen,
  onClose,
  currentPersona,
  allPersonas,
  onPersonasChange,
  poolState,
  onOpenKeys,
}: PersonaModalProps) {
  const [formData, setFormData] = useState<PersonaConfig>(currentPersona);
  const [isEditingExisting, setIsEditingExisting] = useState(true);
  const [exportJsonUrl, setExportJsonUrl] = useState<string | null>(null);
  const [showBuilderPrompt, setShowBuilderPrompt] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showAiGen, setShowAiGen] = useState(false);
  const [aiDesc, setAiDesc] = useState("");
  const [aiProvider, setAiProvider] = useState<"groq" | "gemini">("groq");
  const [aiGroqModel, setAiGroqModel] = useState<string>(GROQ_TEXT_MODELS[0].id);
  const [aiGeminiModel, setAiGeminiModel] = useState<string>("gemini-3.1-flash-lite");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pastedJsonText, setPastedJsonText] = useState("");
  const [pasteJsonError, setPasteJsonError] = useState<string | null>(null);

  // Voice Design (Gemini 3.8 Voices API) state
  const [showVoiceDesign, setShowVoiceDesign] = useState(false);
  const [vdProjectId, setVdProjectId] = useState(poolState.activeProjectId);
  const [vdModel, setVdModel] = useState<"gemini-3.8-flash-tts" | "gemini-3.8-flash-lite-tts">("gemini-3.8-flash-tts");
  const [vdDisplayName, setVdDisplayName] = useState("");
  const [vdLanguage, setVdLanguage] = useState("hi-IN");
  const [vdPrompt, setVdPrompt] = useState("");
  const [vdLoading, setVdLoading] = useState(false);
  const [vdError, setVdError] = useState<string | null>(null);
  const [vdResult, setVdResult] = useState<{
    voiceId: string;
    displayName: string;
    sampleAudioDataUrl: string | null;
    durationSeconds: number;
  } | null>(null);
  const [vdSampleText, setVdSampleText] = useState(
    "Namaste dosto! Aaj hum ek naya video shuru karte hain."
  );
  const [vdTestingSample, setVdTestingSample] = useState(false);
  const [vdTestAudioUrl, setVdTestAudioUrl] = useState<string | null>(null);
  const [vdSavedNotice, setVdSavedNotice] = useState<string | null>(null);
  const [savedDesignedVoices, setSavedDesignedVoices] = useState<DesignedVoiceRecord[]>([]);
  const [vdListLoading, setVdListLoading] = useState(false);
  const [vdLibraryVoices, setVdLibraryVoices] = useState<
    Array<{ id: string; displayName: string; type: string; languageCode: string; gender: string; isCustom?: boolean }>
  >([]);

  useEffect(() => {
    if (!isOpen) return;
    setFormData(currentPersona);
    setIsEditingExisting(!!allPersonas[currentPersona.id]);
    setVdProjectId(poolState.activeProjectId);
    setVdDisplayName(currentPersona.name || "Custom Voice");
    setSavedDesignedVoices(loadDesignedVoices());
    setVdError(null);
    setVdSavedNotice(null);
  }, [currentPersona, allPersonas, isOpen, poolState.activeProjectId]);

  const buildDefaultVoiceDesignPrompt = () => {
    const parts = [
      formData.perceivedAge ? `${formData.perceivedAge}-year-old` : "",
      formData.gender.toLowerCase(),
      formData.title || "narrator",
      formData.pacingNote ? `with ${formData.pacingNote}` : "",
    ].filter(Boolean);
    setVdPrompt(parts.join(" "));
  };

  const getSelectedVdApiKey = () => {
    const proj =
      poolState.projects.find((p) => p.id === vdProjectId) || poolState.projects[0];
    return proj?.apiKey?.trim() || "";
  };

  const handleDesignVoice = async () => {
    const apiKey = getSelectedVdApiKey();
    if (!apiKey) {
      setVdError("No Gemini API key found for the selected project. Open API Keys first.");
      return;
    }
    if (!vdPrompt.trim()) {
      setVdError("Please enter a Voice Description prompt (age, tone, accent, style).");
      return;
    }
    setVdLoading(true);
    setVdError(null);
    setVdResult(null);
    setVdTestAudioUrl(null);
    setVdSavedNotice(null);
    try {
      const res = await fetch("/api/design-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "design",
          apiKey,
          model: vdModel,
          displayName: vdDisplayName.trim() || formData.name || "Custom Voice",
          languageCode: vdLanguage,
          prompt: vdPrompt.trim(),
          store: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          `[${res.status}] ${data.error || "Voice Design API failed"}`
        );
      }
      const nextResult = {
        voiceId: data.voiceId,
        displayName: data.displayName,
        sampleAudioDataUrl: data.sampleAudioDataUrl,
        durationSeconds: data.durationSeconds || 0,
      };
      setVdResult(nextResult);

      // Auto-persist in localStorage immediately so the designed voice never disappears
      const updatedList = saveDesignedVoice({
        voiceId: data.voiceId,
        displayName: data.displayName,
        model: vdModel,
        languageCode: vdLanguage,
        prompt: vdPrompt.trim(),
        sampleAudioDataUrl: data.sampleAudioDataUrl,
        createdAt: Date.now(),
      });
      setSavedDesignedVoices(updatedList);
      setVdSavedNotice("Auto-saved to My Designed Voices!");
    } catch (err: any) {
      setVdError(err.message || "Voice Design request failed");
    } finally {
      setVdLoading(false);
    }
  };

  const handleTestDesignedVoiceSample = async (voiceId: string) => {
    const apiKey = getSelectedVdApiKey();
    if (!apiKey) {
      setVdError("No Gemini API key found for the selected project.");
      return;
    }
    if (!vdSampleText.trim()) return;
    setVdTestingSample(true);
    setVdError(null);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: vdSampleText.trim(),
          voiceName: voiceId,
          model: vdModel,
          apiKey,
          directorPrompt: vdPrompt.trim() || formData.directorPrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate Hindi/Hinglish test sample");
      }
      setVdTestAudioUrl(data.audioDataUrl);
    } catch (err: any) {
      setVdError(err.message || "Failed to test designed voice");
    } finally {
      setVdTestingSample(false);
    }
  };

  const handleApplyAndSaveToCurrent = (voiceId: string) => {
    const updatedPersona: PersonaConfig = { ...formData, baseVoice: voiceId };
    setFormData(updatedPersona);
    const updatedAll = saveSinglePersona(updatedPersona);
    onPersonasChange(updatedAll, updatedPersona.id);
    setVdSavedNotice(`Saved & applied "${voiceId}" to ${updatedPersona.name}!`);
  };

  const handleSaveAsNewCharacter = (voiceId: string, displayName: string, promptText?: string) => {
    const cleanName = (displayName || "Designed Voice").trim();
    const newId = `persona_${Date.now()}`;
    const newPersona: PersonaConfig = {
      id: newId,
      name: cleanName,
      title: "Custom Designed Voice",
      domain: formData.domain || "Shorts & Reels",
      gender: formData.gender || "Female",
      perceivedAge: formData.perceivedAge || "25",
      avatarEmoji: "🎨",
      baseVoice: voiceId,
      pacingNote: formData.pacingNote || "Natural Shorts pace (~155 WPM).",
      directorPrompt: promptText || formData.directorPrompt || `Speaker: ${cleanName}`,
      templates: [
        {
          id: `template_${Date.now()}`,
          title: `${cleanName} Sample`,
          topic: "Shorts",
          text: vdSampleText.trim() || "Namaste dosto! Aaj hum ek naya video shuru karte hain.",
        },
      ],
      isBuiltIn: false,
    };
    const updatedAll = saveSinglePersona(newPersona);
    onPersonasChange(updatedAll, newPersona.id);
    setFormData(newPersona);
    setIsEditingExisting(true);
    setVdSavedNotice(`Created & selected new character "${cleanName}"!`);
  };

  const handleListApiVoices = async () => {
    const apiKey = getSelectedVdApiKey();
    if (!apiKey) {
      setVdError("No Gemini API key found for the selected project. Open API Keys first.");
      return;
    }
    setVdListLoading(true);
    setVdError(null);
    try {
      const res = await fetch("/api/design-voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list", apiKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(`[${res.status}] ${data.error || "Failed to list voices"}`);
      }
      const list = (data.voices || []) as Array<{
        id: string;
        displayName: string;
        type: string;
        languageCode: string;
        gender: string;
        isCustom?: boolean;
      }>;
      setVdLibraryVoices(list);
      // Also sync any custom voices returned from Google API into local Saved Designed Voices
      let nextSaved = loadDesignedVoices();
      for (const lv of list) {
        if (lv.isCustom && lv.id && !nextSaved.some((s) => s.voiceId === lv.id)) {
          nextSaved = saveDesignedVoice({
            voiceId: lv.id,
            displayName: lv.displayName || lv.id,
            model: vdModel,
            languageCode: lv.languageCode || "hi-IN",
            prompt: "",
            sampleAudioDataUrl: null,
            createdAt: Date.now(),
          });
        }
      }
      setSavedDesignedVoices(nextSaved);
    } catch (err: any) {
      setVdError(err.message || "Failed to fetch Extended Voices");
    } finally {
      setVdListLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleStartNew = () => {
    const newId = `persona_${Date.now()}`;
    const newPersona: PersonaConfig = {
      id: newId,
      name: "New Voice Character",
      title: "Custom Voice Narrator",
      domain: "Explainers & Commentary",
      gender: "Female",
      perceivedAge: "25",
      avatarEmoji: "🎙️",
      baseVoice: "Kore",
      pacingNote: "Natural conversational pace (~145 WPM) with clear diction.",
      directorPrompt: `Speaker: New Voice Character, natural conversational style.

Style: Clear, engaging voice speaking in natural Hinglish or English. Warm and informative.

Voice: Balanced pitch with clear clarity and crisp articulation.

Pacing: Steady flowing pace (~145 WPM). Natural brief pauses at commas and full stops.`,
      templates: [
        {
          id: `template_${Date.now()}`,
          title: "Sample Introductory Script",
          topic: "General",
          text: "Namaste dosto! Aaj hum baat karenge ek bohot hi interesting topic ke baare mein. Dhyan se suniye aur enjoy kijiye!",
        },
      ],
    };
    setFormData(newPersona);
    setIsEditingExisting(false);
  };

  const handleSave = () => {
    if (!formData.name.trim()) {
      alert("Please give this persona a name.");
      return;
    }

    const updated = saveSinglePersona(formData);
    onPersonasChange(updated, formData.id);
    onClose();
  };

  const handleDelete = () => {
    if (formData.isBuiltIn || DEFAULT_PERSONAS[formData.id]) {
      alert(`${formData.name} is a built-in character preset and cannot be deleted.`);
      return;
    }
    if (!confirm(`Are you sure you want to delete "${formData.name}"?`)) return;

    const updated = deletePersona(formData.id);
    onPersonasChange(updated, "arya");
    onClose();
  };

  const handleExportJson = () => {
    const jsonStr = exportPersonasToJson();
    const blob = new Blob([jsonStr], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    setExportJsonUrl(url);

    const a = document.createElement("a");
    a.href = url;
    a.download = "audio-studio-personas.json";
    a.click();
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        const beforeIds = new Set(Object.keys(allPersonas));
        const result = importPersonasFromJson(text);
        if (result) {
          const freshIds = Object.keys(result).filter((k) => !beforeIds.has(k));
          const pick = freshIds[0] || Object.keys(result).pop()!;
          alert("Persona imported successfully!");
          onPersonasChange(result, pick);
        } else {
          alert("Invalid persona JSON file — no valid character found.");
        }
      };
      reader.readAsText(file);
    }
    e.target.value = "";
  };

  const handleDirectPasteImport = () => {
    setPasteJsonError(null);
    const text = pastedJsonText.trim();
    if (!text) {
      setPasteJsonError("Please paste your character JSON first.");
      return;
    }
    const beforeIds = new Set(Object.keys(allPersonas));
    const result = importPersonasFromJson(text);
    if (result) {
      const freshIds = Object.keys(result).filter((k) => !beforeIds.has(k));
      const pick = freshIds[0] || Object.keys(result).pop()!;
      alert("Persona imported successfully!");
      onPersonasChange(result, pick);
      setShowPasteModal(false);
      setPastedJsonText("");
    } else {
      setPasteJsonError("Invalid persona JSON — could not parse character. Please check that it has valid format.");
    }
  };

  const handleResetDefaults = () => {
    if (confirm("Reset all personas to original built-in defaults? Custom personas will be replaced.")) {
      const reset = resetPersonasToDefaults();
      onPersonasChange(reset, "arya");
      onClose();
    }
  };

  const handleCopyBuilderPrompt = async () => {
    try {
      await navigator.clipboard.writeText(PERSONA_BUILDER_PROMPT);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1500);
    } catch {
      alert("Copy failed — please manually select and copy from the preview below.");
    }
  };

  const handleDownloadBuilderPrompt = () => {
    const blob = new Blob([PERSONA_BUILDER_PROMPT], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = PERSONA_BUILDER_PROMPT_FILENAME;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Studio ke andar hi AI se character banao (hamare free models se, no copy-paste)
  const handleAiGenerate = async () => {
    if (!aiDesc.trim() || aiGenerating) return;
    const hasGroq = !!poolState.groqApiKey?.trim();
    const activeProj = poolState.projects.find((p) => p.id === poolState.activeProjectId) || poolState.projects[0];
    const hasGemini = !!activeProj?.apiKey?.trim();
    if (!hasGroq && !hasGemini) {
      setAiError("Pehle API key dalo (upar Keys button se).");
      onOpenKeys();
      return;
    }
    setAiGenerating(true);
    setAiError(null);
    try {
      const res = await fetch("/api/build-persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: aiDesc.trim(),
          provider: hasGroq ? aiProvider : "gemini",
          model: (hasGroq ? aiProvider : "gemini") === "gemini" ? aiGeminiModel : aiGroqModel,
          groqApiKey: poolState.groqApiKey || "",
          geminiApiKey: activeProj?.apiKey || "",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "AI generate fail");
      setFormData(data.persona);
      setIsEditingExisting(false);
      setShowAiGen(false);
      setAiDesc("");
    } catch (e) {
      setAiError(e instanceof Error ? e.message : "AI generate fail ho gaya");
    }
    setAiGenerating(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-900">
                {isEditingExisting ? `Edit Persona: ${formData.name}` : "Create New Persona"}
              </h3>
              <p className="text-xs text-slate-500">
                Customize voice, director prompt, pacing and style for Gemini TTS
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleStartNew}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Persona</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-700">
          {/* AI Character Builder Prompt — simple 3-step, koi complication nahi */}
          <div className="rounded-xl border border-amber-300 bg-amber-50/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowBuilderPrompt(!showBuilderPrompt)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-amber-900 hover:bg-amber-50 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Bot className="w-4 h-4" />
                <span>Build Character with AI (ChatGPT / Claude / Gemini)</span>
              </span>
              <span className="text-[11px] font-semibold">{showBuilderPrompt ? "Hide ▲" : "Show ▼"}</span>
            </button>
            {showBuilderPrompt && (
              <div className="px-4 pb-4 space-y-2.5">
                <ol className="text-[11px] text-slate-600 space-y-1 list-decimal list-inside leading-relaxed">
                  <li><b>Copy</b> the prompt below.</li>
                  <li><b>Paste</b> into ChatGPT / Claude / Gemini — it will interview you about voice style, pacing, and tone.</li>
                  <li>Answer the questions — the AI will ask for your preferred language style, character details, and generate a <b>.json file or code block</b>. Click <b>Paste JSON</b> (or <b>Upload .json</b>) below to load it instantly!</li>
                </ol>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyBuilderPrompt}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                  >
                    {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedPrompt ? "Copied!" : "Copy Prompt"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadBuilderPrompt}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .txt</span>
                  </button>
                </div>
                <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap text-[10px] font-mono bg-white border border-amber-200 rounded-lg p-3 text-slate-700 leading-relaxed">
                  {PERSONA_BUILDER_PROMPT}
                </pre>
              </div>
            )}
          </div>

          {/* AI Generate directly inside studio */}
          <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAiGen(!showAiGen)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                <span>Instant In-Studio Generator (Groq / Gemini)</span>
              </span>
              <span className="text-[11px] font-semibold">{showAiGen ? "Hide ▲" : "Show ▼"}</span>
            </button>
            {showAiGen && (
              <div className="px-4 pb-4 space-y-2.5">
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Describe your character in 1–2 sentences — the form will auto-fill, then click <b>Save Persona</b>.
                </p>
                <textarea
                  value={aiDesc}
                  onChange={(e) => setAiDesc(e.target.value)}
                  rows={2}
                  placeholder="e.g. Young energetic tech educator, natural conversational flow, authoritative yet approachable"
                  className="w-full p-2.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-emerald-500 leading-relaxed"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={aiProvider}
                    onChange={(e) => setAiProvider(e.target.value as "groq" | "gemini")}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
                  >
                    <option value="groq">Groq Free Tier (30 RPM • 1K RPD)</option>
                    <option value="gemini">Gemini / Gemma Free Tier</option>
                  </select>
                  {aiProvider === "groq" ? (
                    <select
                      value={aiGroqModel}
                      onChange={(e) => setAiGroqModel(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-700 focus:outline-none cursor-pointer max-w-[280px]"
                    >
                      {GROQ_TEXT_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={aiGeminiModel}
                      onChange={(e) => setAiGeminiModel(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-700 focus:outline-none cursor-pointer max-w-[280px]"
                    >
                      {GEMINI_TEXT_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={handleAiGenerate}
                    disabled={aiGenerating || !aiDesc.trim()}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiGenerating ? "Generating..." : "Generate Character"}</span>
                  </button>
                </div>
                {aiError && <p className="text-[11px] text-rose-600 font-medium">{aiError}</p>}
              </div>
            )}
          </div>

          {/* Identity Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-slate-600 font-medium mb-1">Avatar Emoji</label>
              <input
                type="text"
                value={formData.avatarEmoji || "🎙️"}
                onChange={(e) => setFormData({ ...formData, avatarEmoji: e.target.value })}
                className="w-full text-center text-xl py-1.5 rounded-lg bg-slate-50 border border-slate-300 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="sm:col-span-6">
              <label className="block text-slate-600 font-medium mb-1">Persona Name</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Prof. Arya, Kabir Storyteller"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-600 font-medium mb-1">Gender</label>
              <select
                value={formData.gender}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value as any })}
                className="w-full px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-300 text-slate-900 font-medium focus:outline-none"
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-600 font-medium mb-1">Perceived Age</label>
              <input
                type="text"
                value={formData.perceivedAge}
                onChange={(e) => setFormData({ ...formData, perceivedAge: e.target.value })}
                placeholder="e.g. 24"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none"
              />
            </div>
          </div>

          {/* Subtitle / Domain */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-slate-600 font-medium mb-1">Persona Title</label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="e.g. Master of Design & History"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-medium mb-1">Topic / Domain</label>
              <input
                type="text"
                value={formData.domain}
                onChange={(e) => setFormData({ ...formData, domain: e.target.value })}
                placeholder="e.g. Tech, History, Explainer, Stories"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Base Voice Selection (30 Prebuilt + Custom Voice Design) */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Volume2 className="w-4 h-4 text-amber-600" />
                <span>Base Google Gemini TTS Voice</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-500">
                  Selected: <strong className="text-amber-700 font-mono">{formData.baseVoice}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !showVoiceDesign;
                    setShowVoiceDesign(next);
                    if (next && !vdPrompt.trim()) buildDefaultVoiceDesignPrompt();
                  }}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    showVoiceDesign
                      ? "bg-amber-500 text-slate-950 border-amber-600"
                      : "bg-white hover:bg-amber-50 text-amber-800 border-amber-300"
                  }`}
                >
                  <Wand2 className="w-3 h-3" />
                  <span>Voice Design (3.8 API)</span>
                </button>
              </div>
            </div>

            {!GEMINI_VOICES.some((v) => v.id === formData.baseVoice) && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-300 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-emerald-900 font-medium">
                  🎨 Custom / Designed Voice Active:{" "}
                  <strong className="font-mono">{formData.baseVoice}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, baseVoice: "Kore" })}
                  className="text-emerald-800 hover:underline font-semibold cursor-pointer shrink-0"
                >
                  Reset to Kore
                </button>
              </div>
            )}

            {showVoiceDesign && (
              <div className="p-3.5 rounded-xl bg-white border border-amber-300 space-y-3 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Wand2 className="w-3.5 h-3.5 text-amber-600" />
                      <span>Design a Brand-New Voice (Gemini 3.8 Voices API)</span>
                    </h4>
                    <p className="text-[10.5px] text-slate-500 mt-0.5">
                      Calls <code className="font-mono text-slate-700">POST /v1beta/voices</code> (<code className="font-mono">VOICE_TYPE_PROMPTED</code>) to generate a custom voice ID &amp; sample audio.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={buildDefaultVoiceDesignPrompt}
                    className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10.5px] font-semibold cursor-pointer"
                  >
                    Fill from Character
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] text-slate-600 font-semibold mb-1">
                      API Key Project
                    </label>
                    <select
                      value={vdProjectId}
                      onChange={(e) => setVdProjectId(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-[11px] text-slate-800"
                    >
                      {poolState.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} {p.apiKey.trim() ? "✓" : "(No Key)"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10.5px] text-slate-600 font-semibold mb-1">
                      Voice Design Model
                    </label>
                    <select
                      value={vdModel}
                      onChange={(e) => setVdModel(e.target.value as any)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-[11px] text-slate-800"
                    >
                      <option value="gemini-3.8-flash-tts">gemini-3.8-flash-tts</option>
                      <option value="gemini-3.8-flash-lite-tts">gemini-3.8-flash-lite-tts</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10.5px] text-slate-600 font-semibold mb-1">
                      Display Name
                    </label>
                    <input
                      type="text"
                      value={vdDisplayName}
                      onChange={(e) => setVdDisplayName(e.target.value)}
                      placeholder="e.g. Arya Custom"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-[11px] text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-[10.5px] text-slate-600 font-semibold mb-1">
                      Language Code
                    </label>
                    <select
                      value={vdLanguage}
                      onChange={(e) => setVdLanguage(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-[11px] text-slate-800"
                    >
                      <option value="hi-IN">hi-IN (Hindi / Hinglish)</option>
                      <option value="en-IN">en-IN (Indian English)</option>
                      <option value="en-US">en-US (US English)</option>
                      <option value="en-GB">en-GB (UK English)</option>
                      <option value="mr-IN">mr-IN (Marathi)</option>
                      <option value="bn-IN">bn-IN (Bengali)</option>
                      <option value="ta-IN">ta-IN (Tamil)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] text-slate-600 font-semibold mb-1">
                    Voice Description Prompt (Age, Timbre, Pitch, Accent, Delivery)
                  </label>
                  <textarea
                    value={vdPrompt}
                    onChange={(e) => setVdPrompt(e.target.value)}
                    rows={3}
                    placeholder="e.g. A 23-year-old warm, curious Indian female history storyteller with rich chest resonance, crisp articulation, and energetic Shorts pacing."
                    className="w-full p-2.5 rounded-lg bg-slate-50 border border-slate-300 text-[11px] text-slate-800 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDesignVoice}
                    disabled={vdLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-[11px] cursor-pointer shadow-2xs"
                  >
                    {vdLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                    <span>{vdLoading ? "Designing Voice..." : "Design Voice via API"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleListApiVoices}
                    disabled={vdListLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-800 font-semibold text-[11px] border border-slate-300 cursor-pointer"
                  >
                    {vdListLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ListMusic className="w-3.5 h-3.5 text-slate-600" />}
                    <span>{vdListLoading ? "Fetching..." : "List API / Extended Voices"}</span>
                  </button>

                  {!getSelectedVdApiKey() && (
                    <button
                      type="button"
                      onClick={onOpenKeys}
                      className="text-[11px] text-amber-700 hover:underline font-semibold cursor-pointer ml-auto"
                    >
                      + Add API Key
                    </button>
                  )}
                </div>

                {vdError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0 break-words">
                      <span className="font-bold">API Response:</span> {vdError}
                    </div>
                  </div>
                )}

                {vdSavedNotice && (
                  <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{vdSavedNotice}</span>
                  </div>
                )}

                {vdResult && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] text-emerald-900">
                        <span className="font-bold">✅ Designed Voice Created &amp; Saved:</span>{" "}
                        <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-emerald-200">
                          {vdResult.voiceId}
                        </code>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleApplyAndSaveToCurrent(vdResult.voiceId)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer"
                        >
                          Save &amp; Apply to {formData.name || "Character"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveAsNewCharacter(vdResult.voiceId, vdResult.displayName, vdPrompt)
                          }
                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                        >
                          + Save as New Character
                        </button>
                      </div>
                    </div>

                    {vdResult.sampleAudioDataUrl && (
                      <div className="space-y-1">
                        <div className="text-[10px] text-emerald-800 font-semibold">
                          Google Default Audition Clip (English):
                        </div>
                        <audio
                          controls
                          src={vdResult.sampleAudioDataUrl}
                          className="w-full h-8"
                        />
                      </div>
                    )}

                    {/* Hindi / Hinglish Live Preview for the Designed Voice */}
                    <div className="pt-2 border-t border-emerald-200/80 space-y-1.5">
                      <div className="text-[10.5px] font-semibold text-emerald-950">
                        Test This Voice in Hindi / Hinglish (via {vdModel}):
                      </div>
                      <div className="flex flex-col sm:flex-row gap-1.5">
                        <input
                          type="text"
                          value={vdSampleText}
                          onChange={(e) => setVdSampleText(e.target.value)}
                          placeholder="Enter Hindi / Hinglish line to test..."
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 text-[11px] text-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => handleTestDesignedVoiceSample(vdResult.voiceId)}
                          disabled={vdTestingSample}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-[11px] cursor-pointer shrink-0"
                        >
                          {vdTestingSample ? "Testing..." : "Test Hindi / Hinglish"}
                        </button>
                      </div>
                      {vdTestAudioUrl && (
                        <audio controls src={vdTestAudioUrl} className="w-full h-8" />
                      )}
                    </div>
                  </div>
                )}

                {savedDesignedVoices.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="text-[10.5px] font-bold text-slate-800">
                      💾 My Saved Designed Voices ({savedDesignedVoices.length})
                    </div>
                    <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                      {savedDesignedVoices.map((sv) => (
                        <div
                          key={sv.voiceId}
                          className={`p-2 rounded-lg border text-[10.5px] space-y-1.5 ${
                            formData.baseVoice === sv.voiceId
                              ? "bg-amber-50 border-amber-400"
                              : "bg-slate-50 border-slate-200"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">
                                {sv.displayName}{" "}
                                <span className="font-mono font-normal text-[9.5px] text-slate-500">
                                  ({sv.voiceId})
                                </span>
                              </div>
                              {sv.prompt && (
                                <div className="text-[10px] text-slate-500 truncate">{sv.prompt}</div>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleApplyAndSaveToCurrent(sv.voiceId)}
                                className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] cursor-pointer"
                              >
                                Save &amp; Apply
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleSaveAsNewCharacter(sv.voiceId, sv.displayName, sv.prompt)
                                }
                                className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                              >
                                + New Character
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setSavedDesignedVoices(deleteDesignedVoice(sv.voiceId))
                                }
                                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Remove from saved list"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          {sv.sampleAudioDataUrl && (
                            <audio controls src={sv.sampleAudioDataUrl} className="w-full h-7" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {vdLibraryVoices.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="text-[10.5px] font-semibold text-slate-700">
                      API Voices Returned ({vdLibraryVoices.length}) — custom voices shown first:
                    </div>
                    <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                      {vdLibraryVoices.slice(0, 60).map((lv) => (
                        <div
                          key={lv.id}
                          className={`p-2 rounded border text-[10.5px] flex items-center justify-between gap-2 ${
                            formData.baseVoice === lv.id
                              ? "bg-amber-100 border-amber-400 text-slate-900"
                              : "bg-slate-50 border-slate-200 text-slate-700"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold truncate flex items-center gap-1">
                              <span>{lv.displayName}</span>
                              {lv.isCustom && (
                                <span className="text-[9px] px-1 rounded bg-emerald-100 text-emerald-800">
                                  Custom
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-[9.5px] text-slate-500 truncate">
                              {lv.id} {lv.languageCode ? `• ${lv.languageCode}` : ""} {lv.gender ? `• ${lv.gender}` : ""}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleApplyAndSaveToCurrent(lv.id)}
                              className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] cursor-pointer"
                            >
                              Use
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveAsNewCharacter(lv.id, lv.displayName)}
                              className="px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] cursor-pointer"
                            >
                              +Char
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-80 overflow-y-auto pr-1">
              {GEMINI_VOICES.map((v) => {
                const isSelected = formData.baseVoice === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setFormData({ ...formData, baseVoice: v.id })}
                    className={`p-2.5 rounded-lg text-left border transition-all cursor-pointer ${
                      isSelected
                        ? "bg-amber-100/60 border-amber-500 shadow-2xs"
                        : "bg-white hover:bg-slate-100 border-slate-200"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-900">{v.name}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                        {v.gender}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-1 line-clamp-1">{v.tone}</p>
                    <p className="text-[10px] text-amber-800 font-semibold mt-0.5">{v.bestFor}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pacing Note */}
          <div>
            <label className="block text-slate-600 font-medium mb-1">
              Pacing & Speed Description (~WPM)
            </label>
            <input
              type="text"
              value={formData.pacingNote}
              onChange={(e) => setFormData({ ...formData, pacingNote: e.target.value })}
              placeholder="e.g. Steady, flowing pace of around 145-155 WPM..."
              className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-slate-900 focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Director Prompt */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-slate-600 font-medium">
                Directorial Prompt (Instructions for Gemini TTS Tone & Emotion)
              </label>
              <span className="text-[11px] text-slate-400">
                Injected before synthesis to steer the voice
              </span>
            </div>
            <textarea
              value={formData.directorPrompt}
              onChange={(e) => setFormData({ ...formData, directorPrompt: e.target.value })}
              rows={8}
              placeholder="Speaker: Prof. Arya, style guidelines, vocal texture..."
              className="w-full p-3 rounded-lg bg-slate-50 border border-slate-300 text-slate-800 font-mono text-[11px] leading-relaxed focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportJson}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-medium text-xs shadow-2xs transition-colors cursor-pointer"
              title="Download all personas as JSON"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>

            <label className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-medium text-xs shadow-2xs transition-colors cursor-pointer" title="Upload a .json file">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload .json</span>
              <input
                type="file"
                accept=".json"
                onChange={handleImportJson}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setShowPasteModal(true);
                setPasteJsonError(null);
              }}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 font-medium text-xs shadow-2xs transition-colors cursor-pointer"
              title="Paste JSON copied from ChatGPT, Claude, or Gemini"
            >
              <Clipboard className="w-3.5 h-3.5 text-amber-700" />
              <span>Paste JSON</span>
            </button>

            <button
              onClick={handleResetDefaults}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-slate-500 hover:text-slate-800 text-xs transition-colors cursor-pointer"
              title="Reset to factory personas"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isEditingExisting && formData.id !== "arya" && (
              <button
                onClick={handleDelete}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 font-medium text-xs transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
            >
              Cancel
            </button>

            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white transition-colors shadow-2xs cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Persona</span>
            </button>
          </div>
        </div>

        {/* Paste JSON Modal Dialog */}
        {showPasteModal && (
          <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-slate-200 space-y-3.5 animate-in fade-in-50">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-800 text-sm">Paste Character JSON</h3>
                  <p className="text-[11px] text-slate-500">
                    Paste the JSON block copied from ChatGPT, Claude, or Gemini. Quotes and formatting are auto-sanitized.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <textarea
                value={pastedJsonText}
                onChange={(e) => {
                  setPastedJsonText(e.target.value);
                  setPasteJsonError(null);
                }}
                rows={9}
                placeholder={`{\n  "persona_rohan1760000000": {\n    "id": "persona_rohan1760000000",\n    "name": "Rohan Tech Guru",\n    ...\n  }\n}`}
                className="w-full p-3 font-mono text-[11px] rounded-lg border border-slate-300 bg-slate-50 text-slate-800 focus:outline-none focus:border-amber-500 leading-relaxed shadow-inner"
              />

              {pasteJsonError && (
                <p className="text-xs text-rose-600 font-medium bg-rose-50 p-2 rounded-md border border-rose-200">
                  {pasteJsonError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDirectPasteImport}
                  className="px-4 py-1.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white shadow-2xs cursor-pointer"
                >
                  Import Character
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
