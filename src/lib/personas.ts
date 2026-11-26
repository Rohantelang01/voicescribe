// ─────────────────────────────────────────────────────────────
// personas.ts
// Dynamic AI Voice Persona Registry for Audio Studio
// Fully customizable, user-editable, stored in LocalStorage
// ─────────────────────────────────────────────────────────────

export interface GeminiVoiceInfo {
  id: string;
  name: string;
  gender: "Female" | "Male";
  tone: string;
  bestFor: string;
}

export const GEMINI_VOICES: GeminiVoiceInfo[] = [
  {
    id: "Zephyr",
    name: "Zephyr",
    gender: "Female",
    tone: "Bright — crisp, lively, clear upper-mid presence",
    bestFor: "Intros, Explainers, Positive News, Tutorials",
  },
  {
    id: "Puck",
    name: "Puck",
    gender: "Male",
    tone: "Upbeat — energetic, youthful, lively & punchy",
    bestFor: "Tech Reviews, Gaming, YouTube Shorts, Reaction",
  },
  {
    id: "Charon",
    name: "Charon",
    gender: "Male",
    tone: "Informative — steady, authoritative, calm & grounded",
    bestFor: "Documentary, Mystery, True Crime, Structured Narration",
  },
  {
    id: "Kore",
    name: "Kore",
    gender: "Female",
    tone: "Firm — balanced, confident, warm chest resonance",
    bestFor: "Documentary, Educational, History, Serious Explainer",
  },
  {
    id: "Fenrir",
    name: "Fenrir",
    gender: "Male",
    tone: "Excitable — passionate, expressive, articulate presence",
    bestFor: "Audiobooks, Storytelling, Podcasts, Long-form Essays",
  },
  {
    id: "Leda",
    name: "Leda",
    gender: "Female",
    tone: "Youthful — fresh, lively, friendly young voice",
    bestFor: "Kids Content, Lifestyle Vlogs, Fashion, Youth Shows",
  },
  {
    id: "Orus",
    name: "Orus",
    gender: "Male",
    tone: "Firm — steady, confident, grounded delivery",
    bestFor: "Documentary, Geo-Facts, Explainers, Corporate Narration",
  },
  {
    id: "Aoede",
    name: "Aoede",
    gender: "Female",
    tone: "Breezy — natural conversational, relaxed & dynamic",
    bestFor: "Finance, Daily Vlogs, Commercials, Corporate",
  },
  {
    id: "Callirrhoe",
    name: "Callirrhoe",
    gender: "Female",
    tone: "Easy-going — relaxed, friendly, smooth flow",
    bestFor: "Travel Vlogs, Lifestyle, Soft Explainers",
  },
  {
    id: "Autonoe",
    name: "Autonoe",
    gender: "Female",
    tone: "Bright — clear, cheerful, sparkling presence",
    bestFor: "Commercials, Kids Stories, Positive News",
  },
  {
    id: "Enceladus",
    name: "Enceladus",
    gender: "Male",
    tone: "Breathy — soft, airy, close-mic texture",
    bestFor: "Intimate Narration, Storytelling, Calm Briefs",
  },
  {
    id: "Iapetus",
    name: "Iapetus",
    gender: "Male",
    tone: "Clear — precise, neutral, highly intelligible",
    bestFor: "E-learning, Tutorials, How-to Guides",
  },
  {
    id: "Umbriel",
    name: "Umbriel",
    gender: "Male",
    tone: "Easy-going — calm, laid-back, smooth talker",
    bestFor: "Podcasts, Chill Commentary, Interviews",
  },
  {
    id: "Algieba",
    name: "Algieba",
    gender: "Male",
    tone: "Smooth — polished, flowing, professional",
    bestFor: "Ads, Brand Films, Announcements",
  },
  {
    id: "Despina",
    name: "Despina",
    gender: "Female",
    tone: "Smooth — silky, gentle, graceful delivery",
    bestFor: "Luxury Brands, Beauty, Wellness",
  },
  {
    id: "Erinome",
    name: "Erinome",
    gender: "Female",
    tone: "Clear — articulate, clean, gentle diction",
    bestFor: "Audiobooks, Explainers, Educational Guides",
  },
  {
    id: "Algenib",
    name: "Algenib",
    gender: "Male",
    tone: "Gravelly — textured, raspy, rugged character",
    bestFor: "Thrillers, Gritty Storytelling, Trailers, Drama",
  },
  {
    id: "Rasalgethi",
    name: "Rasalgethi",
    gender: "Male",
    tone: "Informative — professional, steady, articulate narrator",
    bestFor: "News, Documentary, Science, History Explainers",
  },
  {
    id: "Laomedeia",
    name: "Laomedeia",
    gender: "Female",
    tone: "Upbeat — positive, lively, expressive energy",
    bestFor: "Reels, Lifestyle, Promos, Engaging Stories",
  },
  {
    id: "Achernar",
    name: "Achernar",
    gender: "Female",
    tone: "Soft — gentle, higher register, warm & delicate",
    bestFor: "Meditation, Bedtime Stories, Intimate Narration",
  },
  {
    id: "Alnilam",
    name: "Alnilam",
    gender: "Male",
    tone: "Firm — confident, stable, trustworthy delivery",
    bestFor: "Finance, News, Documentary, Corporate",
  },
  {
    id: "Schedar",
    name: "Schedar",
    gender: "Male",
    tone: "Even — measured, composed, steady rhythm",
    bestFor: "Reports, Analysis, Podcasts",
  },
  {
    id: "Gacrux",
    name: "Gacrux",
    gender: "Female",
    tone: "Mature — experienced, grounded, poised female voice",
    bestFor: "Documentary, Biographies, Authority Narration",
  },
  {
    id: "Pulcherrima",
    name: "Pulcherrima",
    gender: "Female",
    tone: "Forward — bright, direct, projecting presence",
    bestFor: "Announcements, Shorts Hooks, Brand Promos",
  },
  {
    id: "Achird",
    name: "Achird",
    gender: "Male",
    tone: "Friendly — approachable, conversational, warm",
    bestFor: "YouTube Explainers, Community, Tutorials",
  },
  {
    id: "Zubenelgenubi",
    name: "Zubenelgenubi",
    gender: "Male",
    tone: "Casual — relaxed, natural, everyday conversational",
    bestFor: "Podcasts, Reaction, Casual Commentary",
  },
  {
    id: "Vindemiatrix",
    name: "Vindemiatrix",
    gender: "Female",
    tone: "Gentle — calm, soft-spoken, soothing cadence",
    bestFor: "Literature, Mindfulness, Cultural Essays",
  },
  {
    id: "Sadachbia",
    name: "Sadachbia",
    gender: "Male",
    tone: "Lively — animated, spirited, expressive bounce",
    bestFor: "Entertainment, Shorts, Dynamic Storytelling",
  },
  {
    id: "Sadaltager",
    name: "Sadaltager",
    gender: "Male",
    tone: "Knowledgeable — wise, professor-like warmth",
    bestFor: "Education, Science, Explainers",
  },
  {
    id: "Sulafat",
    name: "Sulafat",
    gender: "Female",
    tone: "Warm — friendly, smooth, caring mid-register",
    bestFor: "Wellness, Family Content, Storytelling, Guides",
  },
];

export interface PersonaTemplate {
  id: string;
  title: string;
  topic: string;
  text: string;
}

export interface PersonaConfig {
  id: string;
  name: string;
  title: string;
  domain: string;
  gender: "Female" | "Male";
  perceivedAge: string;
  avatarUrl?: string;
  avatarEmoji?: string;
  baseVoice: string;
  pacingNote: string;
  directorPrompt: string;
  templates: PersonaTemplate[];
  isBuiltIn?: boolean;
}

export const DEFAULT_PERSONAS: Record<string, PersonaConfig> = {
  arya: {
    id: "arya",
    name: "Arya Short",
    title: "Curious Storyteller & Virtual History Educator",
    domain: "Indian History, Art & Culture Shorts",
    gender: "Female",
    perceivedAge: "23",
    avatarUrl: "/professors/profile-pictures/arya-profile.png",
    avatarEmoji: "🏛️",
    baseVoice: "Kore",
    pacingNote:
      "Fast, energetic Shorts pace (155–165 WPM) with rich chest resonance, crisp articulation, and dramatic historical nuance.",
    directorPrompt:
      "Warm, curious, articulate 23-year-old Indian female history storyteller with rich chest resonance, grounded confidence, fast energetic Shorts pace (~155-165 WPM), and brief suspenseful pauses before key historical revelations.",
    templates: [
      {
        id: "template_chaturanga1731737780",
        title: "Chaturanga: Ancient Origin of Chess",
        topic: "Ancient Indian Warfare & Games",
        text: `Chess koi European game nahi hai... yeh Bharat ki Chaturanga sena ki 1,500 saal purani ran-neeti hai! Chhati sadi CE mein, Gupta samrajya ke dauran, is khel ko Ashtapada naam ke ek eight-by-eight grid board par tayyar kiya gaya tha. Par yeh sirf koi aam board game nahi tha. Chaturanga ka matlab tha chaar ang—yani prachin Bharatiya sena ke chaar mukhya hisse: paidal sainik, ghudsawar, yuddha-hathi aur rath. Inke saath sena ko lead karne ke liye the Raja aur unka Mantri. Is khel ka maksad bina khoon bahaye, rajaon aur senapatiyon ko battlefield ki ran-neeti aur vyuh-rachna sikhana tha. Saatvin sadi ke kavi Banabhatta ne Harshacharita mein likha ki Raja Harsha ke daur mein jung sirf Ashtapada board par ladi jaati thi! Yahan se yeh khel Persia gaya jahan ise Chatrang kaha gaya, fir Arab mein Shatranj, aur aakhirkaar Europe pahunch kar yeh Chess ban gaya. Jahan hamara Hathi Bishop bana aur Rath bana Rook. To simple words mein, aaj duniya bhar ke grandmasters jis game ko khelte hain, uski dharohar Bharat ke prachin yuddha-vigyan se judi hai.`,
      },
    ],
    isBuiltIn: true,
  },
  leo: {
    id: "leo",
    name: "Leo Short",
    title: "Fast-Paced Tech Explainer for Shorts",
    domain: "Educational Tech Shorts & Reels",
    gender: "Male",
    perceivedAge: "26",
    avatarEmoji: "🦁",
    baseVoice: "Puck",
    pacingNote:
      "Fast-exciting pace (~160-165 WPM). Crisp articulation, rapid momentum, and punchy pauses before technical punchlines.",
    directorPrompt:
      "Upbeat, enthusiastic 26-year-old Indian male tech explainer with crisp articulation, friendly dost-like energy, fast Shorts pace (~160-165 WPM), and punchy pauses before technical terms.",
    templates: [
      {
        id: "template_sample_leo001",
        title: "WhatsApp End-to-End Encryption",
        topic: "Cybersecurity & Privacy",
        text: `Chalo sixty second me samajhte hain ki End-to-End Encryption kya hota hai. WhatsApp par jab tum message bhejte ho, to kya WhatsApp use padh sakta hai? Jawab hai bilkul nahi. Encryption do keys par chalta hai, Public Key aur Private Key. Ise ek special tijori ki tarah samjho.`,
      },
    ],
    isBuiltIn: true,
  },
  gyan: {
    id: "gyan",
    name: "Gyan Short",
    title: "Energetic Geo-Facts Hype Guru",
    domain: "Fast & Energetic Map Animation Geo-Facts for Reels/Shorts",
    gender: "Male",
    perceivedAge: "44",
    avatarEmoji: "🌍",
    baseVoice: "Orus",
    pacingNote:
      "Fast-exciting pace (~145 WPM) with punchy, rapid-fire delivery and quick hype pauses before big reveals.",
    directorPrompt:
      "High-energy, excited 44-year-old Indian male geo-facts narrator with punchy, rapid-fire Shorts delivery (~145-160 WPM), clear emphasis on numbers, and quick dramatic pauses before big reveals.",
    templates: [
      {
        id: "template_smallestcountries1792800000000",
        title: "Duniya Ke Sabse Chhote Desh",
        topic: "Geography Facts",
        text: `Duniya ka sabse chhota desh kaunsa hai? Vatican City, sirf 0.44 square kilometre! Doosre number pe Monaco, jise aap paidal ek ghante mein ghoom sakte ho. Aur teesre number pe Nauru, bas 21 square kilometre ka poora desh! Agla fact miss mat karna, follow kar lo!`,
      },
    ],
    isBuiltIn: true,
  },
};

export const DEFAULT_PERSONA_ID = "arya";
const PERSONAS_STORAGE_KEY = "audio_studio_personas_v4";
const PROMPT38_MIGRATION_KEY = "voicescribe.prompt38Migrated.v1";

export function loadPersonas(): Record<string, PersonaConfig> {
  if (typeof window === "undefined") {
    return DEFAULT_PERSONAS;
  }

  try {
    const raw = localStorage.getItem(PERSONAS_STORAGE_KEY);
    if (!raw) {
      // Clear legacy persona keys so old voices do not linger
      localStorage.removeItem("audio_studio_personas_v2");
      localStorage.removeItem("audio_studio_personas_v3");
      localStorage.setItem(PROMPT38_MIGRATION_KEY, "1");
      savePersonas(DEFAULT_PERSONAS);
      return DEFAULT_PERSONAS;
    }

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Object.keys(parsed).length === 0) {
      savePersonas(DEFAULT_PERSONAS);
      return DEFAULT_PERSONAS;
    }

    // Preserve saved customizations (including designed custom voice IDs) while keeping defaults present
    const merged: Record<string, PersonaConfig> = { ...DEFAULT_PERSONAS };
    for (const [id, persona] of Object.entries(parsed)) {
      if (persona && typeof persona === "object") {
        merged[id] = persona as PersonaConfig;
      }
    }

    // One-time upgrade: align built-in defaults' directorPrompt with Gemini 3.8 speechMetadata.style
    if (!localStorage.getItem(PROMPT38_MIGRATION_KEY)) {
      for (const [defId, defPersona] of Object.entries(DEFAULT_PERSONAS)) {
        if (merged[defId]) {
          merged[defId] = {
            ...merged[defId],
            directorPrompt: defPersona.directorPrompt,
          };
        }
      }
      localStorage.setItem(PROMPT38_MIGRATION_KEY, "1");
      savePersonas(merged);
    }

    return merged;
  } catch (err) {
    console.error("Failed to load personas:", err);
    return DEFAULT_PERSONAS;
  }
}

export function savePersonas(personas: Record<string, PersonaConfig>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PERSONAS_STORAGE_KEY, JSON.stringify(personas));
  } catch (err) {
    console.error("Failed to save personas:", err);
  }
}

export function saveSinglePersona(persona: PersonaConfig): Record<string, PersonaConfig> {
  const all = loadPersonas();
  all[persona.id] = persona;
  savePersonas(all);
  return all;
}

export function deletePersona(personaId: string): Record<string, PersonaConfig> {
  if (DEFAULT_PERSONAS[personaId]) {
    return loadPersonas();
  }
  const all = loadPersonas();
  delete all[personaId];
  if (Object.keys(all).length === 0) {
    all.arya = DEFAULT_PERSONAS.arya;
  }
  savePersonas(all);
  return all;
}

export function resetPersonasToDefaults(): Record<string, PersonaConfig> {
  savePersonas(DEFAULT_PERSONAS);
  return DEFAULT_PERSONAS;
}

export function exportPersonasToJson(): string {
  const all = loadPersonas();
  return JSON.stringify(all, null, 2);
}

export function importPersonasFromJson(jsonStr: string): Record<string, PersonaConfig> | null {
  const map = parsePersonaMap(jsonStr);
  if (!map) {
    console.error("Invalid persona JSON import.");
    return null;
  }
  const merged = { ...loadPersonas(), ...map };
  savePersonas(merged);
  return merged;
}

/**
 * Lenient JSON parser for LLM-generated persona files.
 * LLMs aksar curly/smart quotes (“ ” ‘ ’), markdown fences ya trailing
 * commas de dete hain — ye sab normalize karke parse karo.
 * Single persona object bhi accept hota hai (map me wrap ho jata hai).
 */
export function sanitizeJsonText(text: string): string {
  let t = (text || "").trim().replace(/^﻿/, "");
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const s = t.indexOf("{");
  const e = t.lastIndexOf("}");
  if (s !== -1 && e > s) t = t.slice(s, e + 1);
  t = t.replace(/[“”„‟]/g, '"').replace(/[‘’‚]/g, "'");
  t = t.replace(/,\s*([}\]])/g, "$1");
  return t;
}

const VALID_VOICE_IDS = new Set(GEMINI_VOICES.map((v) => v.id));

function coercePersona(id: string, p: unknown): PersonaConfig | null {
  if (!p || typeof p !== "object") return null;
  const o = p as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.name !== "string" || typeof o.baseVoice !== "string") {
    return null;
  }
  const trimmedVoice = o.baseVoice.trim();
  const isCustomVoiceId =
    trimmedVoice.startsWith("voice_") ||
    trimmedVoice.startsWith("voices/") ||
    trimmedVoice.length > 0;
  const voiceId = VALID_VOICE_IDS.has(trimmedVoice)
    ? trimmedVoice
    : isCustomVoiceId
    ? trimmedVoice
    : "Kore";
  const voiceInfo = GEMINI_VOICES.find((v) => v.id === voiceId);
  const gender = o.gender === "Male" || o.gender === "Female" ? o.gender : voiceInfo?.gender || "Female";
  const templates = Array.isArray(o.templates)
    ? o.templates
        .filter(
          (t): t is Record<string, unknown> =>
            !!t && typeof t === "object" && typeof (t as Record<string, unknown>).text === "string"
        )
        .map((t, i) => ({
          id: typeof t.id === "string" ? t.id : `template_${Date.now()}_${i}`,
          title: typeof t.title === "string" ? t.title : `Sample ${i + 1}`,
          topic: typeof t.topic === "string" ? t.topic : "General",
          text: t.text as string,
        }))
    : [];
  return {
    id: o.id,
    name: o.name,
    title: typeof o.title === "string" ? o.title : "Custom Voice Narrator",
    domain: typeof o.domain === "string" ? o.domain : "General",
    gender,
    perceivedAge: typeof o.perceivedAge === "string" ? o.perceivedAge : "25",
    avatarEmoji: typeof o.avatarEmoji === "string" ? o.avatarEmoji : "🎙️",
    baseVoice: voiceId,
    pacingNote:
      typeof o.pacingNote === "string" ? o.pacingNote : "Natural conversational pace (~145 WPM).",
    directorPrompt: typeof o.directorPrompt === "string" ? o.directorPrompt : "",
    templates:
      templates.length > 0
        ? templates
        : [
            {
              id: `template_${Date.now()}`,
              title: "Sample Script",
              topic: "General",
              text: "Namaste doston! Ye mera pehla sample script hai.",
            },
          ],
    isBuiltIn: false,
  };
}

export function parsePersonaMap(jsonStr: string): Record<string, PersonaConfig> | null {
  try {
    const parsed: unknown = JSON.parse(sanitizeJsonText(jsonStr));
    if (!parsed || typeof parsed !== "object") return null;
    const map: Record<string, PersonaConfig> = {};
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.baseVoice === "string" && typeof rec.id === "string") {
      // Single persona object (map me wrap nahi hai)
      const c = coercePersona(rec.id, rec);
      if (c) map[c.id] = c;
    } else {
      for (const [k, v] of Object.entries(rec)) {
        const c = coercePersona(k, v);
        if (c) map[c.id] = c;
      }
    }
    return Object.keys(map).length > 0 ? map : null;
  } catch (err) {
    console.error("Invalid persona JSON import:", err);
    return null;
  }
}

export interface DesignedVoiceRecord {
  voiceId: string;
  displayName: string;
  model: string;
  languageCode: string;
  prompt: string;
  sampleAudioDataUrl?: string | null;
  createdAt: number;
}

const DESIGNED_VOICES_KEY = "voicescribe.designedVoices.v1";

export function loadDesignedVoices(): DesignedVoiceRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DESIGNED_VOICES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDesignedVoice(record: DesignedVoiceRecord): DesignedVoiceRecord[] {
  const existing = loadDesignedVoices().filter((v) => v.voiceId !== record.voiceId);
  const next = [record, ...existing].slice(0, 30);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DESIGNED_VOICES_KEY, JSON.stringify(next));
    } catch {
      // If localStorage quota is tight because of sampleAudioDataUrl, strip old audio clips
      const slim = next.map((v, idx) =>
        idx === 0 ? v : { ...v, sampleAudioDataUrl: null }
      );
      try {
        window.localStorage.setItem(DESIGNED_VOICES_KEY, JSON.stringify(slim));
      } catch {
        const noAudio = next.map((v) => ({ ...v, sampleAudioDataUrl: null }));
        window.localStorage.setItem(DESIGNED_VOICES_KEY, JSON.stringify(noAudio));
      }
    }
  }
  return next;
}

export function deleteDesignedVoice(voiceId: string): DesignedVoiceRecord[] {
  const next = loadDesignedVoices().filter((v) => v.voiceId !== voiceId);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DESIGNED_VOICES_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }
  return next;
}
