"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import PersonaModal from "@/components/persona/PersonaModal";
import ApiKeyModal from "@/components/modals/ApiKeyModal";
import { TTSPoolState, loadTTSPoolState } from "@/lib/tts-projects";
import {
  PersonaConfig,
  loadPersonas,
  DEFAULT_PERSONAS,
  DEFAULT_PERSONA_ID,
} from "@/lib/personas";

export default function SettingsPage() {
  const router = useRouter();
  const [poolState, setPoolState] = useState<TTSPoolState | null>(null);
  const [allPersonas, setAllPersonas] = useState<Record<string, PersonaConfig>>(DEFAULT_PERSONAS);
  const [activePersonaId, setActivePersonaId] = useState<string>(DEFAULT_PERSONA_ID);
  const [isKeyModalOpen, setIsKeyModalOpen] = useState(false);

  useEffect(() => {
    const loadedPool = loadTTSPoolState();
    const loadedPersonas = loadPersonas();
    let savedId = DEFAULT_PERSONA_ID;
    try {
      const stored = window.localStorage.getItem("voicescribe.activePersonaId");
      if (stored && loadedPersonas[stored]) savedId = stored;
      else savedId = Object.keys(loadedPersonas)[0] || DEFAULT_PERSONA_ID;
    } catch {
      savedId = Object.keys(loadedPersonas)[0] || DEFAULT_PERSONA_ID;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPoolState(loadedPool);
    setAllPersonas(loadedPersonas);
    setActivePersonaId(savedId);
  }, []);

  if (!poolState) {
    return (
      <div className="min-h-screen bg-[#faf7f2] dark:bg-[#0f131a] flex items-center justify-center text-slate-500 dark:text-slate-400 text-base">
        Loading Settings...
      </div>
    );
  }

  const activePersona = allPersonas[activePersonaId] || DEFAULT_PERSONAS[DEFAULT_PERSONA_ID];

  const handlePersonasChange = (
    updatedPersonas: Record<string, PersonaConfig>,
    newActiveId: string
  ) => {
    setAllPersonas(updatedPersonas);
    setActivePersonaId(newActiveId);
    try {
      window.localStorage.setItem("voicescribe.activePersonaId", newActiveId);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="min-h-screen bg-[#faf7f2] dark:bg-[#0f131a] text-slate-900 dark:text-slate-100 transition-colors">
      <PersonaModal
        isOpen={true}
        fullScreen={true}
        onClose={() => router.push("/")}
        currentPersona={activePersona}
        allPersonas={allPersonas}
        onPersonasChange={handlePersonasChange}
        poolState={poolState}
        onOpenKeys={() => setIsKeyModalOpen(true)}
      />

      <ApiKeyModal
        isOpen={isKeyModalOpen}
        onClose={() => setIsKeyModalOpen(false)}
        poolState={poolState}
        onSaveState={setPoolState}
      />
    </div>
  );
}
