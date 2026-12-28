"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Header, { ActiveTab } from "@/components/layout/Header";
import ApiKeyModal from "@/components/modals/ApiKeyModal";
import PersonaModal from "@/components/persona/PersonaModal";
import AudioHistoryModal from "@/components/modals/AudioHistoryModal";
import LeftSidebarVault from "@/components/layout/LeftSidebarVault";
import StudioTab from "@/components/tabs/StudioTab";
import AudioToSrtTab from "@/components/tabs/AudioToSrtTab";
import AudioCleanerTab from "@/components/tabs/AudioCleanerTab";
import AudioMergerTab from "@/components/tabs/AudioMergerTab";
import SrtCleanerTab from "@/components/tabs/SrtCleanerTab";
import ModelTestChatTab from "@/components/tabs/ModelTestChatTab";
import { TTSPoolState, loadTTSPoolState } from "@/lib/tts-projects";
import {
  PersonaConfig,
  loadPersonas,
  DEFAULT_PERSONAS,
  DEFAULT_PERSONA_ID,
} from "@/lib/personas";
import { PipelineVoiceoverPart, dataUrlToFile } from "@/lib/pipeline-store";
import {
  savePipelineText,
  savePipelineFiles,
  loadPipelineSession,
} from "@/lib/pipeline-persist";

const VALID_TABS: ActiveTab[] = ["studio", "merger", "cleaner", "transcribe", "srt-cleaner", "chat-test"];

export default function Home() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>("studio");
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);
  const [isPersonaModalOpen, setIsPersonaModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [poolState, setPoolState] = useState<TTSPoolState | null>(null);

  // Dynamic Personas State
  const [allPersonas, setAllPersonas] = useState<Record<string, PersonaConfig>>(DEFAULT_PERSONAS);
  // Last selected character persist — reload par Arya default nahi, wahi khulega
  const [activePersonaId, setActivePersonaId] = useState<string>(() => {
    try {
      if (typeof window !== "undefined") {
        const saved = window.localStorage.getItem("voicescribe.activePersonaId");
        if (saved) return saved;
      }
    } catch {
      /* ignore */
    }
    return DEFAULT_PERSONA_ID;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem("voicescribe.activePersonaId", activePersonaId);
    } catch {
      /* ignore */
    }
  }, [activePersonaId]);

  // Connected Studio Pipeline State
  const [pipelineVoiceoverParts, setPipelineVoiceoverParts] = useState<PipelineVoiceoverPart[]>([]);
  const [pipelineAudioFile, setPipelineAudioFile] = useState<File | null>(null);
  const [pipelineAudioSource, setPipelineAudioSource] = useState<string | null>(null);
  const [pipelineSrt, setPipelineSrt] = useState<string | null>(null);
  const [pipelineSrtName, setPipelineSrtName] = useState<string | null>(null);
  // SRT Cleaner bundle: exact script (studio se aaye to auto, warna user paste karega)
  const [pipelineScript, setPipelineScript] = useState<string | null>(null);
  const [pipelineScriptLabel, setPipelineScriptLabel] = useState<string | null>(null);
  const [pipelineLinkId, setPipelineLinkId] = useState<string | null>(null);
  const [studioIncomingText, setStudioIncomingText] = useState<{ text: string; linkId?: string; nonce: number } | null>(null);
  // SRT Cleaner bundle: SRT ke saath uska audio
  const [pipelineSrtAudio, setPipelineSrtAudio] = useState<File | null>(null);
  const [pipelineSrtAudioLabel, setPipelineSrtAudioLabel] = useState<string | null>(null);

  // Reload-proof session: restore hone tak save mat karo (khaali overwrite se bachao)
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    loadPipelineSession().then((snap) => {
      if (snap) {
        if (snap.srt) setPipelineSrt(snap.srt);
        if (snap.srtAudioLabel) setPipelineSrtAudioLabel(snap.srtAudioLabel);
        if (snap.script) {
          setPipelineScript(snap.script);
          setPipelineScriptLabel(snap.scriptLabel);
        }
        if (snap.linkId) setPipelineLinkId(snap.linkId);
        if (snap.audioSource) setPipelineAudioSource(snap.audioSource);
        if (snap.mainAudioFile) setPipelineAudioFile(snap.mainAudioFile);
        if (snap.srtAudioFile) setPipelineSrtAudio(snap.srtAudioFile);
        if (snap.activeTab && (VALID_TABS as string[]).includes(snap.activeTab)) {
          setActiveTab(snap.activeTab as ActiveTab);
        }
      }
      setSessionReady(true);
    });
  }, []);

  // Har pipeline change par session persist (reload ke baad sab wapas)
  useEffect(() => {
    if (!sessionReady) return;
    savePipelineText({
      srt: pipelineSrt,
      srtAudioLabel: pipelineSrtAudioLabel,
      srtAudioName: pipelineSrtAudio?.name || null,
      srtAudioType: pipelineSrtAudio?.type || null,
      script: pipelineScript,
      scriptLabel: pipelineScriptLabel,
      linkId: pipelineLinkId,
      audioSource: pipelineAudioSource,
      audioName: pipelineAudioFile?.name || null,
      audioType: pipelineAudioFile?.type || null,
      activeTab,
    });
    savePipelineFiles(pipelineAudioFile, pipelineSrtAudio);
  }, [
    sessionReady,
    pipelineSrt,
    pipelineSrtAudio,
    pipelineSrtAudioLabel,
    pipelineScript,
    pipelineScriptLabel,
    pipelineLinkId,
    pipelineAudioFile,
    pipelineAudioSource,
    activeTab,
  ]);

  useEffect(() => {
    const loadedPool = loadTTSPoolState();
    setPoolState(loadedPool);

    const loadedPersonas = loadPersonas();
    setAllPersonas(loadedPersonas);
    if (!loadedPersonas[activePersonaId]) {
      setActivePersonaId(Object.keys(loadedPersonas)[0] || DEFAULT_PERSONA_ID);
    }
  }, []);

  // Clear active pipeline handoffs when Vault Audios / SRTs are cleared
  useEffect(() => {
    const onAudioCleared = (ev: Event) => {
      const detail = (ev as CustomEvent<{ all: boolean }>).detail;
      if (detail?.all) {
        setPipelineVoiceoverParts([]);
        setPipelineAudioFile(null);
        setPipelineAudioSource(null);
        setPipelineSrtAudio(null);
        setPipelineSrtAudioLabel(null);
      }
    };
    const onSrtCleared = (ev: Event) => {
      const detail = (ev as CustomEvent<{ all: boolean }>).detail;
      if (detail?.all) {
        setPipelineSrt(null);
        setPipelineSrtName(null);
      }
    };
    window.addEventListener("vault-audio-deleted", onAudioCleared);
    window.addEventListener("vault-srt-deleted", onSrtCleared);
    return () => {
      window.removeEventListener("vault-audio-deleted", onAudioCleared);
      window.removeEventListener("vault-srt-deleted", onSrtCleared);
    };
  }, []);

  if (!poolState) {
    return (
      <div className="min-h-screen bg-[#faf7f2] dark:bg-[#0f131a] flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm">
        Initializing VoiceScribe...
      </div>
    );
  }

  const activePersona = allPersonas[activePersonaId] || DEFAULT_PERSONAS[DEFAULT_PERSONA_ID];
  const activeProject =
    poolState.projects.find((p) => p.id === poolState.activeProjectId) || poolState.projects[0];

  const handlePersonasChange = (
    updatedPersonas: Record<string, PersonaConfig>,
    newActiveId: string
  ) => {
    setAllPersonas(updatedPersonas);
    setActivePersonaId(newActiveId);
  };

  // ─── Pipeline Handoff Handlers ────────────────────────────────
  const handleSendPartsToMerger = (parts: PipelineVoiceoverPart[]) => {
    setPipelineVoiceoverParts(parts);
    setActiveTab("merger");
  };

  const handleSendAudioToCleaner = (audioDataUrlOrFile: string | File, filename?: string, linkId?: string | null) => {
    if (typeof audioDataUrlOrFile === "string") {
      const file = dataUrlToFile(audioDataUrlOrFile, filename || "studio_voiceover.wav");
      setPipelineAudioFile(file);
    } else {
      setPipelineAudioFile(audioDataUrlOrFile);
    }
    setPipelineAudioSource("Studio / Merger");
    setPipelineLinkId(linkId || null);
    setActiveTab("cleaner");
  };

  const handleSendAudioToTranscribe = (audioDataUrlOrFile: string | File, filename?: string, scriptText?: string, linkId?: string | null) => {
    if (typeof audioDataUrlOrFile === "string") {
      const file = dataUrlToFile(audioDataUrlOrFile, filename || "cleaned_audio.mp3");
      setPipelineAudioFile(file);
    } else {
      setPipelineAudioFile(audioDataUrlOrFile);
    }
    setPipelineAudioSource("Audio Cleaner");
    // Studio se script aayi to rakho, warna purani script stale ho jayegi — clear karo
    setPipelineScript(scriptText || null);
    setPipelineScriptLabel(scriptText ? "Studio voice script" : null);
    setPipelineLinkId(linkId || null);
    setActiveTab("transcribe");
  };

  const handleSendSrtToCleaner = (srtContent: string, audioFile?: File | null, audioLabel?: string | null, scriptText?: string | null, linkId?: string | null) => {
    setPipelineSrt(srtContent);
    setPipelineSrtAudio(audioFile || null);
    setPipelineSrtAudioLabel(audioLabel || null);
    // Linked script bhi saath travel karegi (SRT+audio+script ka package).
    // Koi script nahi aayi to purani clear — dusre context ki stale script chipakna nahi chahiye.
    setPipelineScript(scriptText || null);
    setPipelineScriptLabel(scriptText ? "Linked script" : null);
    setPipelineLinkId(linkId || null);
    setActiveTab("srt-cleaner");
  };

  const handleClearCleanerScript = () => {
    setPipelineScript(null);
    setPipelineScriptLabel(null);
    setPipelineLinkId(null);
  };

  return (
    <div className="h-dvh bg-[#faf7f2] dark:bg-[#0f131a] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden font-sans selection:bg-blue-500/20 selection:text-blue-700 dark:selection:text-blue-200 transition-colors">
      {/* Header with logo, tabs + key icon (all pickers live inside tabs now) */}
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenKeys={() => setIsKeyModalOpen(true)}
        showKeyWarning={
          !poolState.projects.some((p) => !!p.apiKey.trim()) || !poolState.groqApiKey?.trim()
        }
      />

      {/* Studio Workspace: fixed 100% body — vault + content, dono ke apne scroll */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Persistent Left Sidebar Asset Vault (Max 20 Audios, 20 SRTs & 20 Texts) */}
        <LeftSidebarVault
          currentActiveTab={activeTab}
          onLoadAudioToTab={(item, targetTab) => {
            const filename = `${item.name}.${item.format || "mp3"}`;
            if (targetTab === "cleaner") {
              handleSendAudioToCleaner(item.dataUrl, filename, item.linkId);
            } else if (targetTab === "transcribe") {
              handleSendAudioToTranscribe(item.dataUrl, filename, undefined, item.linkId);
            } else if (targetTab === "merger") {
              setActiveTab("merger");
            }
          }}
          onLoadSrtToTab={(item, targetTab) => {
            setPipelineLinkId(item.linkId || null);
            if (targetTab === "transcribe") {
              setPipelineSrt(item.srtContent);
              setPipelineSrtName(item.name);
              setActiveTab("transcribe");
            } else if (targetTab === "srt-cleaner") {
              setPipelineSrt(item.srtContent);
              setPipelineSrtName(item.name);
              setActiveTab("srt-cleaner");
            }
          }}
          onLoadTextToTab={(item, targetTab) => {
            if (targetTab === "studio") {
              setStudioIncomingText({ text: item.textContent, linkId: item.linkId, nonce: Date.now() });
              setActiveTab("studio");
            } else if (targetTab === "srt-cleaner") {
              setPipelineScript(item.textContent);
              setPipelineScriptLabel(`Vault text (${item.name})`);
              setPipelineLinkId(item.linkId || null);
              setActiveTab("srt-cleaner");
            }
          }}
        />

        {/* Main Content Container — all tabs remain mounted (hidden)
            so background tasks (transcribe/transform) keep running on tab switch. */}
        <main
          className={`flex-1 min-h-0 w-full px-4 sm:px-5 lg:px-6 py-5 overflow-y-auto overscroll-contain ${
            activeTab === "cleaner"
              ? "xl:overflow-hidden"
              : activeTab !== "studio"
              ? "lg:overflow-hidden"
              : ""
          }`}
        >
          <div className={activeTab === "studio" ? "" : "hidden"}>
            <StudioTab
              poolState={poolState}
              onUpdatePoolState={setPoolState}
              onOpenKeys={() => setIsKeyModalOpen(true)}
              persona={activePersona}
              allPersonas={allPersonas}
              onSelectPersona={setActivePersonaId}
              onOpenPersonaModal={() => router.push("/settings")}
              incomingText={studioIncomingText}
              onSendToMerger={handleSendPartsToMerger}
              onSendToCleaner={handleSendAudioToCleaner}
              onSendToTranscribe={handleSendAudioToTranscribe}
            />
          </div>

          <div className={activeTab === "merger" ? "lg:h-full lg:min-h-0" : "hidden"}>
            <AudioMergerTab
              initialVoiceoverParts={pipelineVoiceoverParts}
              activePersona={activePersona}
              onSendToCleaner={handleSendAudioToCleaner}
              onSendToTranscribe={handleSendAudioToTranscribe}
            />
          </div>

          <div className={activeTab === "cleaner" ? "xl:h-full xl:min-h-0" : "hidden"}>
            <AudioCleanerTab
              initialFile={pipelineAudioFile}
              initialSourceLabel={pipelineAudioSource}
              initialLinkId={pipelineLinkId}
              activePersona={activePersona}
              onSendToTranscribe={handleSendAudioToTranscribe}
              onOpenHistory={() => setIsHistoryModalOpen(true)}
            />
          </div>

          <div className={activeTab === "transcribe" ? "lg:h-full lg:min-h-0" : "hidden"}>
            <AudioToSrtTab
              poolState={poolState}
              onOpenKeys={() => setIsKeyModalOpen(true)}
              activePersona={activePersona}
              initialFile={pipelineAudioFile}
              initialSourceLabel={pipelineAudioSource}
              initialSrt={pipelineSrt}
              initialSrtName={pipelineSrtName}
              initialScript={pipelineScript}
              initialLinkId={pipelineLinkId}
              onSendToSrtCleaner={handleSendSrtToCleaner}
              onManualFileSelect={handleClearCleanerScript}
            />
          </div>

          <div className={activeTab === "srt-cleaner" ? "lg:h-full lg:min-h-0" : "hidden"}>
            <SrtCleanerTab
              poolState={poolState}
              onOpenKeys={() => setIsKeyModalOpen(true)}
              activePersona={activePersona}
              initialSrt={pipelineSrt}
              initialSrtName={pipelineSrtName}
              initialAudioFile={pipelineSrtAudio}
              initialAudioLabel={pipelineSrtAudioLabel}
              initialScript={pipelineScript}
              initialScriptLabel={pipelineScriptLabel}
              initialLinkId={pipelineLinkId}
              onClearScript={handleClearCleanerScript}
              onStartNewProject={() => setActiveTab("studio")}
            />
          </div>

          <div className={activeTab === "chat-test" ? "lg:h-full lg:min-h-0" : "hidden"}>
            <ModelTestChatTab
              poolState={poolState}
              onOpenKeys={() => setIsKeyModalOpen(true)}
            />
          </div>
        </main>
      </div>

      {/* Footer / System Status */}
      <footer className="shrink-0 border-t border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-[#141922]/90 py-3 text-xs text-slate-500 dark:text-slate-400 transition-colors">
        <div className="w-full px-4 sm:px-5 lg:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Local FFmpeg Engine Active</span>
            <span>&bull;</span>
            <span>
              Character:{" "}
              <strong className="text-slate-800 dark:text-slate-100 font-semibold">{activePersona.name}</strong> ({activePersona.baseVoice})
            </span>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Project: <strong className="text-slate-700 dark:text-slate-200">{activeProject?.name}</strong>
            </span>
            <span>
              TTS: <span className="font-mono text-slate-700 dark:text-slate-200">{poolState.selectedModel}</span>
            </span>
          </div>
        </div>
      </footer>

      {/* Modal 1: API Keys Configuration Modal */}
      <ApiKeyModal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
        poolState={poolState}
        onSaveState={setPoolState}
      />

      {/* Modal 2: Custom Persona Builder Modal */}
      <PersonaModal
        isOpen={isPersonaModalOpen}
        onClose={() => setIsPersonaModalOpen(false)}
        currentPersona={activePersona}
        allPersonas={allPersonas}
        onPersonasChange={handlePersonasChange}
        poolState={poolState}
        onOpenKeys={() => setIsKeyModalOpen(true)}
      />

      {/* Modal 3: Local Audio Stack History Modal (Max 20 FIFO) */}
      <AudioHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        onSelectForCleaner={handleSendAudioToCleaner}
        onSelectForTranscribe={handleSendAudioToTranscribe}
      />
    </div>
  );
}
